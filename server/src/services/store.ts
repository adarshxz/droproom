import Redis from 'ioredis'
import { config } from '../config'
import { reject } from './errors'
import type { Room, Person, Revision, Message } from '../../../shared/model'
import { digest } from './security'

export const db = new Redis(config.redis, {
  maxRetriesPerRequest: 1,
  commandTimeout: 5000,
  autoResendUnfulfilledCommands: false,
})
db.on('error', () => console.warn('Redis connection unavailable'))
export type State = Omit<Room, 'people'> & {
  sessions: Record<string, Person>
  hash?: string
  ids: string[]
  pins: string[]
  revision: number
  version: number
}
export const key = (id: string) => config.prefix + 'room:' + id
const invite = (code: string) => config.prefix + 'invite:' + code
// Count missing codes separately so a lab sharing one IP can still join a class.
export async function resolveCode(code: string, ip: string) {
  const id = await db.eval(
    `
    local misses = tonumber(redis.call('GET', KEYS[2]) or '0')
    if misses >= 8 then return -1 end
    local room = redis.call('GET', KEYS[1])
    if not room and redis.call('INCR', KEYS[2]) == 1 then
      redis.call('EXPIRE', KEYS[2], 60)
    end
    return room
  `,
    2,
    invite(code),
    config.prefix + 'rate:miss:' + digest(ip),
  )
  if (id === -1) reject(429, 'Too many incorrect codes. Try again in one minute.')
  return typeof id === 'string' ? id : null
}
export function visible(s: State): Room {
  const { id, code, created, expires, owner, locked, accepting, protected: protectedRoom } = s
  return {
    id,
    code,
    created,
    expires,
    owner,
    locked,
    accepting,
    protected: protectedRoom,
    people: Object.values(s.sessions),
  }
}
export async function load(id: string) {
  const raw = await db.hget(key(id), 'meta')
  if (!raw) reject(404, 'Room expired or closed.')
  const state: State = JSON.parse(raw)
  if (state.expires <= Date.now()) reject(410, 'Room expired.')
  return state
}
export async function authorize(id: string, token: string, owner = false) {
  const s = await load(id)
  const me = s.sessions[digest(token)]
  if (!me) reject(401, 'Session ended. Join again.')
  if (owner && me.id !== s.owner) reject(403, 'Only the room owner can do that.')
  return { s, me }
}
export async function read<T = Message>(s: State, fields: string[]): Promise<T[]> {
  if (!fields.length) return []
  const values = await db.hmget(key(s.id), ...fields)
  return values.flatMap((x) => (x ? [JSON.parse(x) as T] : []))
}
// Metadata, sessions, history and clipboard live under one TTL. Compare-and-set
// also covers the invite index, so rotating a code invalidates racing joins.
const script = `
local rev = redis.call('HGET',KEYS[1],'version')
if (rev or '0') ~= ARGV[1] then return 0 end
if ARGV[1] ~= '0' and redis.call('GET',KEYS[2]) ~= ARGV[2] then return 0 end
if ARGV[3]=='close' then redis.call('DEL',KEYS[1],KEYS[2]) return 1 end
if ARGV[1]=='0' or KEYS[2]~=KEYS[3] then
 if redis.call('EXISTS',KEYS[3])==1 then return -1 end
 if KEYS[2]~=KEYS[3] then redis.call('DEL',KEYS[2]) end
 redis.call('SET',KEYS[3],ARGV[2])
end
redis.call('HSET',KEYS[1],'meta',ARGV[4],'version',tonumber(ARGV[1])+1)
if ARGV[5]~='' then redis.call('HSET',KEYS[1],ARGV[5],ARGV[6]) end
if #ARGV>6 then redis.call('HDEL',KEYS[1],unpack(ARGV,7)) end
redis.call('PEXPIREAT',KEYS[1],ARGV[3])
redis.call('PEXPIREAT',KEYS[3],ARGV[3])
return 1`
export class CodeTaken extends Error {}
export async function save(
  s: State,
  patch: { old?: string; put?: [string, Message | Revision[]]; remove?: string[]; close?: boolean } = {},
) {
  const result = await db.eval(
    script,
    3,
    key(s.id),
    invite(patch.old || s.code),
    invite(s.code),
    s.version,
    s.id,
    patch.close ? 'close' : s.expires,
    JSON.stringify({ ...s, version: s.version + 1 }),
    patch.put?.[0] || '',
    JSON.stringify(patch.put?.[1] ?? null),
    ...(patch.remove || []),
  )
  if (result === -1) throw new CodeTaken()
  if (result !== 1) reject(409, 'Room changed. Please retry.')
  s.version++
}
export async function limit(scope: string, identity: string, max: number, seconds = 60) {
  const count = await db.eval(
    "local n=redis.call('INCR',KEYS[1]) if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end return n",
    1,
    config.prefix + 'rate:' + scope + ':' + digest(identity),
    seconds,
  )
  if (Number(count) > max) reject(429, 'Too many requests. Please slow down.')
}
// A single Socket.IO node serializes local membership checks, commits and
// broadcasts. Redis version checks protect against competing writers.
const queues = new Map<string, Promise<unknown>>()
export async function serial<T>(id: string, fn: () => Promise<T>) {
  const prev = queues.get(id) || Promise.resolve()
  const next = prev.then(fn, fn)
  queues.set(id, next)
  try {
    return await next
  } finally {
    if (queues.get(id) === next) queues.delete(id)
  }
}
