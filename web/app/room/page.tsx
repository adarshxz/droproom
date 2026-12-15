'use client'
import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  ClipboardList,
  Users,
  Settings2,
  Pin,
  Timer,
  LogOut,
  Bell,
  BellOff,
  UserMinus,
  X,
  UserPlus,
  Download,
  Lock,
  Unlock,
  KeyRound,
} from 'lucide-react'
import { useRoom, type RoomClient } from '@/lib/use-room'
import { download, minutes, request } from '@/lib/client'
import { durations, type Message } from '../../../shared/model'
import { Brand, Theme, CopyButton, Modal, Icon } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Clipboard } from '@/components/clipboard'
import { Chat, RichText } from '@/components/chat'
import { Snippet } from '@/components/snippet'
import './room.css'

function Countdown({ expires, onEnd }: { expires: number; onEnd: () => void }) {
  const [now, set] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const diff = Math.max(0, Math.ceil((expires - now) / 1000))
  useEffect(() => {
    if (!diff) onEnd()
  }, [diff, onEnd])
  return (
    <span className="timer" title="Time remaining">
      <Timer />
      {[Math.floor(diff / 3600), Math.floor(diff / 60) % 60, diff % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':')}
    </span>
  )
}
function RoomView({ client }: { client: RoomClient }) {
  const {
    data: { room, online, pins },
    session,
    status,
    notice,
    emit,
    pages,
    show,
    error,
    finish,
    notifications,
    toggleNotifications,
  } = client
  const owner = session.me.id === room.owner
  const [left, openLeft] = useState(false)
  const [right, openRight] = useState(() => window.innerWidth >= 1100)
  const [dialog, open] = useState('')
  const [pin, select] = useState<Message>()
  const [busy, wait] = useState(false)
  const close = () => {
    open('')
    select(undefined)
  }
  const url = location.origin + '/#' + room.code
  async function act(fn: () => Promise<unknown>) {
    wait(true)
    try {
      await fn()
    } catch (e) {
      close()
      show((e as Error).message)
    } finally {
      wait(false)
    }
  }
  function change(body: object) {
    void act(async () => {
      await request('', 'PATCH', body, session)
      close()
    })
  }
  function exportChat(type: string) {
    void act(async () => {
      const items = await pages(true)
      const md = type === 'md'
      const text = items
        .map((m) => {
          const heading =
            m.author.name +
            ' · ' +
            new Date(m.time).toISOString() +
            (m.filename ? ' · ' + m.filename : '')
          const fence = '\u0060'.repeat(
            Math.max(3, ...(m.body.match(/\u0060+/g) || []).map((s) => s.length + 1)),
          )
          return md
            ? '### ' + heading + '\n\n' + fence + (m.language || 'text') + '\n' + m.body + '\n' + fence
            : heading + '\n' + m.body
        })
        .join('\n\n')
      download('droproom.' + type, text)
      close()
    })
  }
  const invite = () => open('Invite people')
  const leave = () =>
    void act(async () => {
      try {
        await request('/session', 'DELETE', undefined, session)
      } catch (e) {
        if (
          !confirm(
            'Server revocation could not be confirmed. Clear this tab now? The server session may remain valid until expiration.',
          )
        )
          throw e
      }
      finish('Session cleared.')
      location.replace('/')
    })
  return (
    <div className="workspace">
      <header className="roomTop">
        <Brand />
        <div className="mobileUsers">
          <Icon
            label="Participants and settings"
            onClick={() => {
              openLeft(!left)
              if (innerWidth < 1100) openRight(false)
            }}
          >
            <Users />
          </Icon>
        </div>
        <div className="roomcode">
          <span>{room.code}</span>
          <CopyButton text={room.code} label="Copy room code" />
        </div>
        <Button onClick={invite} size="sm" aria-label="Invite">
          <UserPlus />
          <span>Invite</span>
        </Button>
        <div className={'connection ' + (status === 'Connected' ? '' : 'offline')} title={status}>
          <span className="dot" />
          <span>{status}</span>
        </div>
        <Countdown
          expires={room.expires - client.offset}
          onEnd={() => finish('This room has expired.')}
        />
        <div className="roomTheme">
          <Theme />
        </div>
        <Icon
          label="Shared clipboard"
          active={right}
          onClick={() => {
            openRight(!right)
            openLeft(false)
          }}
        >
          <ClipboardList />
        </Icon>
      </header>
      <div className="layout">
        <aside className={'people ' + (left ? 'open' : '')}>
          <div className="sideTitle">
            <Users />
            Participants <small>{online.length} online</small>
            <div className="mobileUsers">
              <Icon label="Close participants" onClick={() => openLeft(false)}>
                <X />
              </Icon>
            </div>
          </div>
          <div className="peopleList">
            {room.people.map((p) => (
              <div className="person" key={p.id}>
                <span className={'avatar ' + (p.id === session.me.id ? 'mine' : '')}>
                  {p.name[0].toUpperCase()}
                </span>
                <div>
                  <div>
                    {p.name}
                    {p.id === session.me.id ? ' (you)' : ''}
                  </div>
                  <small>
                    {p.id === room.owner ? 'Owner · ' : ''}
                    {online.includes(p.id) ? 'Online' : 'Offline'}
                  </small>
                </div>
                {owner && p.id !== session.me.id && (
                  <Icon
                    label={'Remove ' + p.name}
                    onClick={() => {
                      if (confirm('Remove ' + p.name + '?'))
                        void act(() => emit('participant:remove', { id: p.id }))
                    }}
                  >
                    <UserMinus />
                  </Icon>
                )}
              </div>
            ))}
            <div className="sideTitle pins">
              <Pin />
              Pinned messages
            </div>
            {!pins.length && <small>Nothing pinned yet.</small>}
            {pins.map((m) => (
              <button key={m.id} className="pinned" onClick={() => select(m)}>
                {m.title || m.body}
              </button>
            ))}
          </div>
          <div className="bottomMenu">
            <small>
              {room.locked ? 'Locked' : room.accepting ? 'Open to invites' : 'Invites paused'} ·{' '}
              {room.protected ? 'Password protected' : 'Code access'}
            </small>
            {owner && (
              <Button variant="outline" onClick={() => open('Room settings')}>
                <Settings2 />
                Room settings
              </Button>
            )}
            <div className="flex items-center justify-between">
              <Button variant="ghost" size="sm" onClick={() => open('Export conversation')}>
                <Download />
                Export
              </Button>
              <Icon
                label={notifications ? 'Disable notifications' : 'Enable notifications'}
                onClick={toggleNotifications}
              >
                {notifications ? <Bell /> : <BellOff />}
              </Icon>
              <button className="link text-xs" onClick={() => open('Shortcuts')}>
                Shortcuts
              </button>
              <div className="mobileUsers">
                <Theme />
              </div>
            </div>
            <Button variant="destructive" onClick={leave} disabled={busy}>
              <LogOut />
              Leave &amp; Clear Session
            </Button>
          </div>
        </aside>
        <Chat client={client} invite={invite} />
        <aside className={'clip ' + (right ? 'open' : '')} inert={!right}>
          <Clipboard client={client} close={() => openRight(false)} />
        </aside>
      </div>
      {(error || notice || status !== 'Connected') && (
        <button
          role="status"
          className="toast"
          onClick={() => {
            show('')
            client.notify('')
          }}
        >
          {error || (status !== 'Connected' ? 'Reconnecting…' : notice)} <X />
        </button>
      )}
      {dialog && (
        <Modal title={dialog} close={close}>
          {dialog === 'Invite people' && (
            <div className="form text-center">
              <QRCodeSVG className="mx-auto rounded-lg" value={url} size={182} marginSize={4} />
              <div className="roomcode justify-center">
                <span>{room.code}</span>
                <CopyButton text={room.code} label="Copy code" />
              </div>
              <div className="flex items-center gap-1">
                <input
                  readOnly
                  aria-label="Invitation link"
                  value={url}
                  onFocus={(e) => e.target.select()}
                />
                <CopyButton show text={url} label="Copy link" />
              </div>
              <p>
                {room.locked || !room.accepting
                  ? 'Joining is currently disabled.'
                  : room.protected
                    ? 'Share the password separately.'
                    : 'Anyone with this invitation can join.'}
              </p>
            </div>
          )}
          {dialog === 'Room settings' && (
            <div className="form">
              <Button variant="outline" disabled={busy} onClick={() => change({ locked: !room.locked })}>
                {room.locked ? <Unlock /> : <Lock />}
                {room.locked ? 'Unlock room' : 'Lock room'}
              </Button>
              <label className="flex items-center gap-3">
                <input
                  className="size-4! mt-0!"
                  type="checkbox"
                  checked={room.accepting}
                  disabled={busy}
                  onChange={(e) => change({ accepting: e.target.checked })}
                />
                Allow new participants
              </label>
              <label>
                Set remaining time
                <select
                  defaultValue=""
                  disabled={busy}
                  onChange={(e) => change({ minutes: Number(e.target.value) })}
                >
                  <option value="" disabled>
                    Choose duration
                  </option>
                  {durations.map((n) => (
                    <option key={n} value={n}>
                      {minutes(n)}
                    </option>
                  ))}
                </select>
              </label>
              <small>Limited to 24 hours from creation. Locking overrides new invitations.</small>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (confirm('Invalidate the old invitation?')) change({ regenerate: true })
                }}
              >
                <KeyRound />
                Regenerate invitation code
              </Button>
              <Button
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  if (confirm('Delete all messages for everyone?')) change({ clear: true })
                }}
              >
                Clear room messages
              </Button>
              <Button
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  if (confirm('Permanently close the room and delete all data?'))
                    void act(() => request('', 'DELETE', undefined, session))
                }}
              >
                Close room permanently
              </Button>
            </div>
          )}
          {dialog === 'Export conversation' && (
            <div className="form">
              <p>
                Exports include all available messages. Avoid saving personal content on shared
                computers.
              </p>
              <Button variant="outline" disabled={busy} onClick={() => exportChat('txt')}>
                Download TXT
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => exportChat('md')}>
                Download Markdown
              </Button>
            </div>
          )}
          {dialog === 'Shortcuts' && (
            <div className="form">
              <p>Enter sends text on desktop. Shift + Enter adds a line.</p>
              <p>Ctrl / ⌘ + Enter sends code or text.</p>
              <p>Ctrl / ⌘ + Shift + K switches mode.</p>
              <p>Ctrl / ⌘ + Alt + C copies the latest message.</p>
            </div>
          )}
        </Modal>
      )}
      {pin && pins.some((p) => p.id === pin.id) && (
        <Modal title="Pinned message" close={close}>
          {pins
            .filter((p) => p.id === pin.id)
            .map((m) =>
              m.language ? <Snippet key={m.id} msg={m} /> : <RichText key={m.id} body={m.body} />,
            )}
        </Modal>
      )}
    </div>
  )
}
export default function RoomPage() {
  const client = useRoom()
  if (!client.session || !client.data)
    return (
      <main className="waiting">
        <Brand />
        <p>{client.ended || client.status + '…'}</p>
        {client.ended ? (
          <Button onClick={() => location.replace('/')}>Back to home</Button>
        ) : (
          <Button
            variant="outline"
            onClick={() => {
              if (confirm('Unable to confirm server revocation while connecting. Clear this tab only?'))
                client.finish('Local session cleared.')
            }}
          >
            Clear local session
          </Button>
        )}
      </main>
    )
  return <RoomView client={client as RoomClient} />
}
