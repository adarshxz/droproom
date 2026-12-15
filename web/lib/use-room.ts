import { useEffect, useRef, useState, useCallback } from 'react'
import { io, type Socket } from 'socket.io-client'
import type { Session, Snapshot, Room, Message, Page, Revision, Person, Ack } from '../../shared/model'
import { api, key, request, RequestError } from './client'

export type Emit = <T = void>(event: string, body: object) => Promise<T>
function send<T>(socket: Socket, event: string, body: object): Promise<T> {
  if (!socket.connected) return Promise.reject(new Error('Reconnecting. Retry once connected.'))
  return new Promise((resolve, reject) =>
    socket.timeout(14000).emit(event, body, (err: Error | null, ack: Ack<T>) => {
      if (err || !ack) return reject(new Error('No acknowledgement. Reconnect or retry.'))
      if (!ack.ok) return reject(new RequestError(ack.error, ack.status))
      resolve(ack.value)
    }),
  )
}
const merge = (a: Message[], b: Message[]) =>
  Array.from(new Map([...a, ...b].map((m) => [m.id, m])).values())
export function useRoom() {
  const socket = useRef<Socket | null>(null)
  const [session, setSession] = useState<Session>()
  const [data, set] = useState<Snapshot>()
  const [offset, setOffset] = useState(0)
  const [status, state] = useState('Connecting')
  const [error, show] = useState('')
  const [ended, setEnded] = useState('')
  const [notice, notify] = useState('')
  const [typing, type] = useState<Record<string, string>>({})
  const [unread, count] = useState(0)
  const [notifications, toggle] = useState(false)
  const enabled = useRef(false)
  const finish = useCallback((reason: string) => {
    sessionStorage.removeItem(key)
    socket.current?.disconnect()
    socket.current = null
    set(undefined)
    setSession(undefined)
    setEnded(reason)
    count(0)
  }, [])
  const emit: Emit = useCallback(
    (event, body) =>
      socket.current ? send(socket.current, event, body) : Promise.reject(Error('Disconnected.')),
    [],
  )
  useEffect(() => {
    let auth: Session
    try {
      auth = JSON.parse(sessionStorage.getItem(key) || 'null')
      if (!auth?.token) throw Error()
    } catch {
      finish('No active session in this tab.')
      return
    }
    setSession(auth)
    const client = io(api, {
      auth: { id: auth.id, token: auth.token },
      autoConnect: false,
      reconnectionDelayMax: 5000,
    })
    socket.current = client
    let timer: ReturnType<typeof setTimeout>
    const timers = new Map<string, ReturnType<typeof setTimeout>>()
    function retry(e: { message: string; status?: number }) {
      if (client !== socket.current) return
      if (e.status && [400, 401, 404, 410].includes(e.status)) {
        finish(e.message)
        return
      }
      state('Reconnecting')
      clearTimeout(timer)
      timer = setTimeout(() => {
        client.disconnect().connect()
      }, 3500)
    }
    client.on('connect', async () => {
      clearTimeout(timer)
      try {
        const snap = await send<Snapshot>(client, 'room:join', {})
        if (!client.connected || client !== socket.current) return
        setOffset(snap.serverTime - Date.now())
        set(snap)
        state('Connected')
        show('')
        type({})
      } catch (e) {
        retry(e as RequestError)
      }
    })
    client.on('connect_error', (e) => {
      state('Reconnecting')
      if (!client.active) retry(e.data || e)
    })
    client.on('disconnect', (reason) => {
      state('Reconnecting')
      if (reason === 'io server disconnect' && socket.current === client)
        retry(new Error('Disconnected'))
    })
    client.on('room:close', () => finish('The owner closed this room.'))
    client.on('room:expired', () => finish('This room has expired.'))
    client.on('participant:remove', () => finish('Your session has ended.'))
    client.on('room:state', (room: Room) => set((d) => d && { ...d, room }))
    client.on('presence:update', (online: string[]) => set((d) => d && { ...d, online }))
    client.on('notice', notify)
    client.on('participant:typing', ({ me, typing }: { me: Person; typing: boolean }) => {
      const display = (text: string) => type((prev) => ({ ...prev, [me.id]: text }))
      clearTimeout(timers.get(me.id))
      display(typing ? me.name : '')
      timers.set(
        me.id,
        setTimeout(() => display(''), 3000),
      )
    })
    client.on('message:send', (msg: Message) => {
      set((d) => d && { ...d, messages: merge(d.messages, [msg]) })
      if (msg.author.id !== auth.me.id && document.hidden) {
        count((n) => n + 1)
        if (enabled.current && Notification.permission === 'granted')
          try {
            new Notification('DropRoom', { body: 'New message in your room', tag: 'room' })
          } catch {}
      }
    })
    function update(msg: Message) {
      set(
        (d) =>
          d && {
            ...d,
            messages: d.messages.map((m) => (m.id === msg.id ? msg : m)),
            pins: msg.pinned ? merge(d.pins, [msg]) : d.pins.filter((m) => m.id !== msg.id),
          },
      )
    }
    client.on('message:edit', update)
    client.on('message:pin', update)
    client.on('message:delete', (id: string) =>
      set(
        (d) =>
          d && {
            ...d,
            messages: d.messages.filter((m) => m.id !== id),
            pins: d.pins.filter((m) => m.id !== id),
            before: d.before === id ? d.messages.find((m) => m.id !== id)?.id : d.before,
          },
      ),
    )
    client.on('messages:clear', () =>
      set((d) => d && { ...d, messages: [], pins: [], before: undefined }),
    )
    function clip(r: Revision, max: number) {
      set((d) => d && { ...d, clipboard: [r, ...d.clipboard].slice(0, max) })
    }
    client.on('clipboard:update', clip)
    client.on('clipboard:clear', clip)
    client.connect()
    const read = () => {
      if (!document.hidden) count(0)
    }
    document.addEventListener('visibilitychange', read)
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload()
    }
    window.addEventListener('pageshow', back)
    return () => {
      socket.current = null
      client.disconnect()
      clearTimeout(timer)
      timers.forEach((t) => clearTimeout(t))
      document.removeEventListener('visibilitychange', read)
      window.removeEventListener('pageshow', back)
    }
  }, [finish])
  useEffect(() => {
    document.title = (unread ? '(' + unread + ') ' : '') + 'DropRoom'
  }, [unread])
  useEffect(() => {
    const t = setTimeout(() => notify(''), 3600)
    return () => clearTimeout(t)
  }, [notice])
  async function toggleNotifications() {
    if (
      !enabled.current &&
      (!('Notification' in window) || (await Notification.requestPermission()) !== 'granted')
    )
      return show('Notifications are unavailable or blocked.')
    enabled.current = !enabled.current
    toggle(enabled.current)
  }
  async function pages(all = false) {
    let before = data?.before
    let messages = data?.messages || []
    while (before && session) {
      const cursor = before
      const page: Page = await request('/messages?before=' + cursor, 'GET', undefined, session)
      messages = merge(page.messages, messages)
      before = page.before
      set((d) =>
        d && d.before === cursor
          ? { ...d, messages: merge(page.messages, d.messages), before: page.before }
          : d,
      )
      if (!all) break
    }
    return messages
  }
  return {
    session,
    data,
    offset,
    status,
    notice,
    notify,
    typing: Object.values(typing).filter(Boolean),
    error,
    show,
    ended,
    finish,
    emit,
    pages,
    toggleNotifications,
    notifications,
    unread,
  }
}
export type RoomClient = ReturnType<typeof useRoom> & { session: Session; data: Snapshot }
