import { Server, Socket } from 'socket.io'
import type { Server as HttpServer } from 'node:http'
import { config, origins } from '../config'
import { authorize, limit, read, save, serial, visible, type State } from '../services/store'
import { credentials, events } from '../validators/input'
import { clipboard, history, updateSettings } from '../services/rooms'
import { failure, reject } from '../services/errors'
import type { Person, Message, Snapshot } from '../../../shared/model'

export function hub(http: HttpServer) {
  const io = new Server(http, {
    cors: { origin: origins },
    maxHttpBufferSize: 320000,
    allowRequest: (req, done) => done(null, origins.includes(req.headers.origin || '')),
  })
  const timers = new Map<string, NodeJS.Timeout>()
  const members = (id: string) =>
    [...(io.sockets.adapter.rooms.get(id) || [])].map((k) => io.sockets.sockets.get(k)!).filter(Boolean)
  const online = (id: string) => [...new Set(members(id).map((p) => p.data.me.id as string))]
  function presence(id: string) {
    io.to(id).emit('presence:update', online(id))
  }
  function end(id: string, event = 'room:close') {
    clearTimeout(timers.get(id))
    timers.delete(id)
    io.to(id).emit(event)
    io.in(id).disconnectSockets(true)
  }
  function schedule(s: State) {
    clearTimeout(timers.get(s.id))
    if (!members(s.id).length) {
      timers.delete(s.id)
      return
    }
    const timer = setTimeout(
      () => {
        void serial(s.id, async () => {
          if (timers.get(s.id) === timer) end(s.id, 'room:expired')
        })
      },
      Math.max(0, s.expires - Date.now()),
    )
    timers.set(s.id, timer)
  }
  function settings(s: State, clear = false) {
    schedule(s)
    io.to(s.id).emit('room:state', visible(s))
    if (clear) io.to(s.id).emit('messages:clear')
  }
  async function remove(s: State, id: string, confirmed?: () => void) {
    const key = Object.keys(s.sessions).find((k) => s.sessions[k].id === id)
    if (!key) reject(404, 'Participant has left.')
    delete s.sessions[key]
    await save(s)
    confirmed?.()
    for (const p of members(s.id))
      if (p.data.me.id === id) {
        p.emit('participant:remove')
        p.disconnect(true)
      }
    settings(s)
  }
  async function action(
    socket: Socket,
    s: State,
    me: Person,
    event: keyof typeof events,
    raw: unknown,
    confirmed: () => void,
  ) {
    const room = io.to(s.id)
    const owner = () => {
      if (s.owner !== me.id) reject(403, 'Owner access required.')
    }
    switch (event) {
      case 'room:join': {
        events[event].parse(raw)
        const [page, pins, clips] = await Promise.all([history(s), read(s, s.pins), clipboard(s)])
        if (!socket.connected) return
        const first = !online(s.id).includes(me.id)
        socket.data.me = me
        await socket.join(s.id)
        schedule(s)
        if (first) socket.to(s.id).emit('notice', me.name + ' joined')
        room.emit('room:state', visible(s))
        presence(s.id)
        return {
          ...page,
          serverTime: Date.now(),
          room: visible(s),
          online: online(s.id),
          pins,
          clipboard: clips,
        } satisfies Snapshot
      }
      case 'room:leave':
        events[event].parse(raw)
        return remove(s, me.id, confirmed)
      case 'room:lock':
        owner()
        await updateSettings(s, events[event].parse(raw))
        return settings(s)
      case 'room:close':
        owner()
        events[event].parse(raw)
        await save(s, { close: true })
        confirmed()
        return end(s.id)
      case 'participant:remove': {
        owner()
        const { id } = events[event].parse(raw)
        if (id === me.id) reject(400, 'Use Leave to leave the room.')
        return remove(s, id)
      }
      case 'participant:typing': {
        const { typing } = events[event].parse(raw)
        socket.to(s.id).emit(event, { me, typing })
        return
      }
      case 'message:send': {
        const input = events[event].parse(raw)
        if (s.ids.includes(input.id)) {
          const [prior] = await read(s, [input.id])
          if (prior.author.id !== me.id) reject(409, 'Message already exists.')
          return prior
        }
        if (input.reply && !s.ids.includes(input.reply))
          reject(409, 'Original message no longer available.')
        const msg: Message = { ...input, author: me, time: Date.now() }
        s.ids.push(msg.id)
        const remove = s.ids.splice(0, Math.max(0, s.ids.length - config.messages))
        s.pins = s.pins.filter((id) => !remove.includes(id))
        await save(s, { put: [msg.id, msg], remove })
        for (const id of remove) room.emit('message:delete', id)
        room.emit('message:send', msg)
        return msg
      }
      case 'message:pin':
      case 'message:edit':
      case 'message:delete': {
        const input: { id: string; body?: string; pinned?: boolean } = events[event].parse(raw)
        if (!s.ids.includes(input.id)) reject(404, 'Message no longer available.')
        const [msg] = await read(s, [input.id])
        if (!msg) reject(404, 'Message no longer available.')
        if ('pinned' in input) {
          msg.pinned = input.pinned
          s.pins = s.pins.filter((id) => id !== msg.id)
          if (input.pinned) s.pins.push(msg.id)
          if (s.pins.length > 10) reject(409, 'Unpin a message first. Limit is 10.')
        } else {
          if (msg.author.id !== me.id) reject(403, 'Only the author can change this message.')
          if (input.body !== undefined) {
            if (!msg.language && input.body.length > config.text) reject(400, 'Text is too long.')
            msg.body = input.body
            msg.edited = Date.now()
          } else {
            s.ids = s.ids.filter((id) => id !== msg.id)
            s.pins = s.pins.filter((id) => id !== msg.id)
            await save(s, { remove: [msg.id] })
            room.emit(event, msg.id)
            return
          }
        }
        await save(s, { put: [msg.id, msg] })
        room.emit(event, msg)
        return
      }
      case 'clipboard:update':
      case 'clipboard:clear': {
        const input: { version: number; body?: string } = events[event].parse(raw)
        if (input.version !== s.revision)
          reject(409, 'Clipboard changed. Review the latest version before saving.')
        const list = await clipboard(s)
        const rev = { version: ++s.revision, body: input.body ?? '', author: me.name, time: Date.now() }
        list.unshift(rev)
        list.length = Math.min(list.length, config.history)
        await save(s, { put: ['clipboard', list] })
        room.emit(event, rev, config.history)
        return rev
      }
    }
  }
  io.use(async (socket, next) => {
    try {
      const auth = credentials.parse(socket.handshake.auth)
      await limit('connect', auth.id, 150)
      await authorize(auth.id, auth.token)
      socket.data.auth = auth
      next()
    } catch (e) {
      next(Object.assign(new Error('Connection denied'), { data: failure(e) }))
    }
  })
  io.on('connection', (socket) => {
    const { id, token } = socket.data.auth as { id: string; token: string }
    let pending = 0
    for (const event of Object.keys(events) as (keyof typeof events)[]) {
      socket.on(event, async (raw, ack) => {
        if (typeof ack !== 'function') return
        if (pending >= 8) return ack({ ok: false, status: 429, error: 'Too many pending actions.' })
        pending++
        try {
          await limit('events', token, 90, 30)
          let acknowledged = false
          const value = await serial(id, async () => {
            if (!socket.connected || (!socket.rooms.has(id) && event !== 'room:join'))
              reject(401, 'Rejoin the room.')
            const { s, me } = await authorize(id, token)
            return action(socket, s, me, event, raw, () => {
              acknowledged = true
              ack({ ok: true })
            })
          })
          if (!acknowledged) ack({ ok: true, value })
        } catch (e) {
          ack(failure(e))
        } finally {
          pending--
        }
      })
    }
    socket.on('disconnect', () => {
      const me = socket.data.me as Person | undefined
      if (!me) return
      if (!online(id).includes(me.id)) io.to(id).emit('notice', me.name + ' left')
      presence(id)
      if (!members(id).length) {
        clearTimeout(timers.get(id))
        timers.delete(id)
      }
    })
  })
  return { io, settings, end, remove }
}
export type Hub = ReturnType<typeof hub>
