import { randomUUID } from 'node:crypto'
import type { z } from 'zod'
import type * as schema from '../validators/input'
import type { Session, Page, Revision } from '../../../shared/model'
import { config } from '../config'
import { code, digest, nickname, passwordHash, token, verify } from './security'
import { CodeTaken, load, save, serial, read, resolveCode, type State } from './store'
import { reject } from './errors'

function session(id: string, name?: string): Session {
  return { id, token: token(), me: { id: randomUUID(), name: name || nickname() } }
}
// Redis reserves each candidate atomically. A collision leaves the old invite intact.
async function reserveCode(s: State, remove: string[] = []) {
  const old = s.code
  for (let i = 0; i < 24; i++) {
    s.code = code()
    if (s.code === old) continue
    try {
      return await save(s, { old: old || undefined, remove })
    } catch (error) {
      if (!(error instanceof CodeTaken)) throw error
    }
  }
  reject(503, 'No free room code found. Please try again.')
}
export async function createRoom(input: z.infer<typeof schema.create>) {
  const result = session(randomUUID(), input.nickname)
  const hash = input.password ? await passwordHash(input.password) : undefined
  const created = Date.now()
  const s: State = {
    id: result.id,
    code: '',
    created,
    expires: created + 60000 * (input.minutes ?? Math.min(60, config.minutes)),
    hash,
    protected: !!hash,
    locked: false,
    accepting: true,
    owner: result.me.id,
    sessions: { [digest(result.token)]: result.me },
    ids: [],
    pins: [],
    revision: 0,
    version: 0,
  }
  await reserveCode(s)
  return { ...result, code: s.code }
}
export async function joinRoom(input: z.infer<typeof schema.join>, ip: string) {
  const id = await resolveCode(input.code, ip)
  if (!id) reject(404, 'Invalid or expired room code.')
  const initial = await load(id)
  if (initial.hash) await verify(initial.hash, input.password)
  return serial(id, async () => {
    const s = await load(id)
    if (s.code !== input.code) reject(404, 'Invitation has changed.')
    if (s.locked || !s.accepting)
      reject(423, s.locked ? 'Room is locked.' : 'New participants are disabled.')
    const people = Object.values(s.sessions)
    if (people.length >= config.people) reject(409, 'Room is full.')
    const result = session(id, input.nickname)
    if (!input.nickname) {
      while (people.some((p) => p.name === result.me.name)) result.me.name = nickname()
    }
    if (people.some((p) => p.name.toLowerCase() === result.me.name.toLowerCase()))
      reject(409, 'That nickname is taken. Choose another.')
    s.sessions[digest(result.token)] = result.me
    await save(s)
    return { ...result, code: s.code }
  })
}
export async function history(s: State, before?: string): Promise<Page> {
  const end = before ? s.ids.indexOf(before) : s.ids.length
  if (end < 0) reject(409, 'History changed. Refresh the room.')
  const start = Math.max(0, end - 25)
  return { messages: await read(s, s.ids.slice(start, end)), before: start ? s.ids[start] : undefined }
}
export async function clipboard(s: State) {
  return (await read<Revision[]>(s, ['clipboard']))[0] || []
}
export async function updateSettings(s: State, input: z.infer<typeof schema.settings>) {
  const old = s.code
  if (input.minutes) {
    s.expires = Math.min(Date.now() + input.minutes * 60000, s.created + config.minutes * 60000)
  }
  if (input.locked !== undefined) s.locked = input.locked
  if (input.accepting !== undefined) s.accepting = input.accepting
  const remove = input.clear ? s.ids.splice(0) : []
  if (input.clear) s.pins = []
  if (input.regenerate) return reserveCode(s, remove)
  await save(s, { old, remove })
}
