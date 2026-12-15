import { it, expect, beforeAll, afterAll, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { io, type Socket } from 'socket.io-client'
import type { AddressInfo } from 'node:net'
import type { Session } from '../shared/model'
vi.hoisted(() => {
  process.env.REDIS_PREFIX = 'droproom-test:' + crypto.randomUUID() + ':'
  process.env.REDIS_URL = 'redis://127.0.0.1:6379'
  process.env.WEB_ORIGIN = 'http://localhost:3200'
  process.env.TURNSTILE_SECRET_KEY = ''
})
import { application } from '../server/src/app'
import { db, load, save, key, limit } from '../server/src/services/store'
import { config } from '../server/src/config'
const { http, io: server } = application()
let url: string
const clients: Socket[] = []
type Auth = Session & { code: string }
beforeAll(async () => {
  await db.ping()
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve))
  url = 'http://127.0.0.1:' + (http.address() as AddressInfo).port
})
afterAll(async () => {
  clients.forEach((c) => c.disconnect())
  await server.close()
  const keys = await db.keys(config.prefix + '*')
  if (keys.length) await db.del(...keys)
  db.disconnect()
})
async function api(path: string, method = 'GET', body?: object, auth?: Auth) {
  const res = await fetch(url + '/rooms' + (auth ? '/' + auth.id : '') + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth?.token },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: res.status, body: res.status === 204 ? null : await res.json(), headers: res.headers }
}
async function create(body = {}) {
  const r = await api('', 'POST', body)
  expect(r.status).toBe(201)
  return r.body as Auth
}
async function join(code: string, body = {}) {
  return api('/join', 'POST', { code, ...body })
}
async function connect({ id, token }: Auth) {
  const socket = io(url, {
    auth: { id, token },
    forceNew: true,
    extraHeaders: { Origin: config.origin },
    reconnection: false,
  })
  clients.push(socket)
  await new Promise<void>((resolve, reject) =>
    socket.once('connect', resolve).once('connect_error', reject),
  )
  return socket
}
const emit = (s: Socket, event: string, body = {}) => s.timeout(2500).emitWithAck(event, body)
it('requires password, owner and valid bearer token, rotates code and deletes data', async () => {
  const a = await create({ password: 'some-room-secret' })
  expect((await join('AAAA')).status).toBe(400)
  expect((await join(a.code, { password: 'no' })).status).toBe(403)
  const b = (await join(a.code, { password: 'some-room-secret' })).body
  expect(b.id).toBe(a.id)
  const result = await api('', 'GET', undefined, b)
  expect(result.headers.get('cache-control')).toMatch(/no-store/)
  expect(JSON.stringify(result.body)).not.toContain('hash')
  expect((await api('', 'PATCH', { clear: true }, b)).status).toBe(403)
  expect((await api('', 'DELETE', undefined, b)).status).toBe(403)
  const fake = { ...a, token: 'b'.repeat(64) }
  expect((await api('/messages', 'GET', undefined, fake)).status).toBe(401)
  await expect(connect(fake)).rejects.toThrow()
  const r = await api('', 'PATCH', { regenerate: true, locked: true }, a)
  expect(r.body.code).not.toBe(a.code)
  expect((await join(a.code)).status).toBe(404)
  expect((await join(r.body.code, { password: 'some-room-secret' })).status).toBe(423)
  expect((await api('/session', 'DELETE', undefined, b)).status).toBe(204)
  expect((await api('/session', 'GET', undefined, b)).status).toBe(401)
  expect((await api('', 'DELETE', undefined, a)).status).toBe(204)
  expect(await db.exists(key(a.id))).toBe(0)
})
it('admits only 20 sessions during racing joins', async () => {
  const a = await create()
  const results = await Promise.all(
    Array.from({ length: 21 }, (_, i) => join(a.code, { nickname: 'Student ' + i })),
  )
  expect(results.filter((x) => x.status === 200)).toHaveLength(19)
  expect(results.filter((x) => x.status === 409)).toHaveLength(2)
})
it('synchronizes, deduplicates, paginates, authorizes and rejects stale revisions', async () => {
  const a = await create(),
    b = (await join(a.code)).body
  const x = await connect(a),
    y = await connect(b)
  await emit(x, 'room:join')
  await emit(y, 'room:join')
  const payload = { id: randomUUID(), body: 'int main() {\n    return 0;\n}', language: 'c' }
  const received = new Promise((resolve) => y.once('message:send', resolve))
  await emit(x, 'message:send', payload)
  expect(await received).toMatchObject(payload)
  await emit(x, 'message:send', payload)
  expect((await load(a.id)).ids.length).toBe(1)
  expect((await emit(y, 'message:edit', { id: payload.id, body: 'bad' })).status).toBe(403)
  expect((await emit(y, 'message:delete', { id: payload.id })).status).toBe(403)
  expect((await emit(y, 'room:lock', { locked: true })).status).toBe(403)
  expect((await emit(x, 'message:edit', { id: payload.id, body: 'changed' })).ok).toBe(true)
  expect((await emit(y, 'message:pin', { id: payload.id, pinned: true })).ok).toBe(true)
  const results = await Promise.all(
    [x, y].map((s, i) => emit(s, 'clipboard:update', { version: 0, body: String(i) })),
  )
  expect(results.filter((r) => r.status === 409)).toHaveLength(1)
  for (let version = 1; version < 12; version++)
    expect((await emit(y, 'clipboard:update', { version, body: String(version) })).ok).toBe(true)
  y.disconnect()
  for (let i = 0; i < 26; i++) await emit(x, 'message:send', { id: randomUUID(), body: 'msg ' + i })
  const z = await connect(b)
  const { value } = await emit(z, 'room:join')
  expect(value.messages).toHaveLength(25)
  expect(value.pins[0].body).toBe('changed')
  expect(value.clipboard).toHaveLength(10)
  expect(value.clipboard[0].body).toBe('11')
  expect(
    (await api('/messages?before=' + value.before, 'GET', undefined, b)).body.messages,
  ).toHaveLength(2)
  await emit(x, 'participant:remove', { id: b.me.id })
  await expect(connect(b)).rejects.toThrow()
  await api('', 'PATCH', { clear: true }, a)
  expect((await load(a.id)).ids).toEqual([])
})
it('expires all fields, sessions and invite index together and notifies clients', async () => {
  const a = await create(),
    x = await connect(a)
  const s = await load(a.id)
  s.expires = Date.now() + 350
  await save(s)
  const expired = new Promise<void>((resolve) => x.once('room:expired', resolve))
  await emit(x, 'room:join')
  await expired
  await new Promise((r) => setTimeout(r, 25))
  expect(await db.exists(key(a.id), config.prefix + 'invite:' + a.code)).toBe(0)
  expect((await api('/session', 'GET', undefined, a)).status).toBe(404)
})
it('rate limits bursts in Redis', async () => {
  await limit('unit', 'sample', 1)
  await expect(limit('unit', 'sample', 1)).rejects.toMatchObject({ status: 429 })
})

it('retries an occupied code, preserves leading zeroes and rejects repeated misses', async () => {
  const security = await import('../server/src/services/security')
  const { resolveCode } = await import('../server/src/services/store')
  const first = await create()
  let free = '0000'
  while (await resolveCode(free, 'probe-' + free)) free = String(Number(free) + 1).padStart(4, '0')
  const gen = vi.spyOn(security, 'code').mockReturnValueOnce(first.code).mockReturnValueOnce(free)
  try {
    const second = await create()
    expect(second.code).toBe(free)
    expect((await join(free)).body.id).toBe(second.id)
    expect((await join(first.code)).body.id).toBe(first.id)
    for (let i = 0; i < 8; i++) expect(await resolveCode('missing', 'test-ip')).toBeNull()
    await expect(resolveCode(free, 'test-ip')).rejects.toMatchObject({ status: 429 })
  } finally {
    gen.mockRestore()
  }
})
