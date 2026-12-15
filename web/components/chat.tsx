import { useEffect, useRef, useState } from 'react'
import { Search, Code2, Send, Type, X, Reply, Pin, Pencil, Trash2, MessagesSquare } from 'lucide-react'
import { Button } from './ui/button'
import { CopyButton, Icon, Modal } from './common'
import { Snippet } from './snippet'
import { detect } from '@/lib/language'
import { time } from '@/lib/client'
import type { RoomClient } from '@/lib/use-room'
import { languages, type Language, type Message } from '../../shared/model'
export function RichText({ body }: { body: string }) {
  return (
    <p className="messageBody">
      {body.split(/(https?:\/\/[^\s<>"']+)/gi).map((part, i) => {
        if (i % 2)
          try {
            const url = new URL(part)
            if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password)
              return (
                <a key={i} href={url.href} target="_blank" rel="noopener noreferrer nofollow ugc">
                  {part}
                </a>
              )
          } catch {}
        return part
      })}
    </p>
  )
}
function Composer({
  client,
  reply,
  cancel,
}: {
  client: RoomClient
  reply?: Message
  cancel: () => void
}) {
  const { emit, status, show } = client
  const [body, write] = useState('')
  const [code, mode] = useState(false)
  const [lang, choose] = useState<Language | ''>('')
  const [title, setTitle] = useState('')
  const [filename, setFile] = useState('')
  const [busy, sending] = useState(false)
  const last = useRef(0)
  const attempt = useRef<{ fingerprint: string; id: string }>(undefined)
  const ref = useRef<HTMLTextAreaElement>(null)
  const guess = detect(body, filename)
  const limit = code ? 50000 : 5000
  useEffect(() => {
    if (reply) ref.current?.focus()
  }, [reply])
  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        mode((v) => !v)
        ref.current?.focus()
      }
    }
    window.addEventListener('keydown', shortcuts)
    return () => window.removeEventListener('keydown', shortcuts)
  }, [])
  async function submit() {
    if (!body.trim() || busy || body.length > limit || status !== 'Connected') return
    if (code && filename && !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,99}$/.test(filename))
      return show('Use letters, numbers, dots, underscores and dashes for the filename.')
    const payload = {
      body,
      reply: reply?.id,
      ...(code
        ? { language: lang || guess, title: title || undefined, filename: filename || undefined }
        : {}),
    }
    const fingerprint = JSON.stringify(payload)
    if (attempt.current?.fingerprint !== fingerprint)
      attempt.current = { fingerprint, id: crypto.randomUUID() }
    sending(true)
    try {
      await emit('message:send', { ...payload, id: attempt.current.id })
      attempt.current = undefined
      write('')
      setTitle('')
      setFile('')
      cancel()
      show('')
      void emit('participant:typing', { typing: false }).catch(() => {})
    } catch (e) {
      show((e as Error).message)
    } finally {
      sending(false)
      requestAnimationFrame(() => ref.current?.focus())
    }
  }
  function change(text: string) {
    write(text)
    if (Date.now() - last.current > 1600 && status === 'Connected') {
      last.current = Date.now()
      void emit('participant:typing', { typing: true }).catch(() => {})
    }
  }
  return (
    <div className={'composer ' + (code ? 'coding' : '')}>
      {reply && (
        <div className="reply">
          <span>
            Replying to {reply.author.name} · {reply.body}
          </span>
          <Icon label="Cancel reply" onClick={cancel}>
            <X />
          </Icon>
        </div>
      )}
      <div className="mode">
        <Button size="sm" variant="ghost" aria-pressed={!code} onClick={() => mode(false)}>
          <Type />
          Text
        </Button>
        <Button size="sm" variant="ghost" aria-pressed={code} onClick={() => mode(true)}>
          <Code2 />
          Code
        </Button>
        {code && (
          <select
            aria-label="Language"
            value={lang}
            onChange={(e) => choose(e.target.value as Language | '')}
          >
            <option value="">Auto · {languages[guess]}</option>
            {Object.entries(languages).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        )}
      </div>
      {code && (
        <div className="flex gap-2 mt-2">
          <input
            aria-label="Title"
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (optional)"
          />
          <input
            maxLength={100}
            aria-label="Filename"
            value={filename}
            onChange={(e) => setFile(e.target.value)}
            placeholder="Filename (optional)"
          />
        </div>
      )}
      <textarea
        ref={ref}
        aria-label={code ? 'Code editor' : 'Message'}
        value={body}
        maxLength={limit}
        readOnly={busy}
        spellCheck={!code}
        placeholder={code ? 'Paste or type code…' : 'Write a message…'}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (
            e.key === 'Enter' &&
            (e.ctrlKey ||
              e.metaKey ||
              (!code && !e.shiftKey && !matchMedia('(pointer: coarse)').matches))
          ) {
            e.preventDefault()
            void submit()
          }
          if (code && e.key === 'Tab' && !e.shiftKey) {
            e.preventDefault()
            e.currentTarget.setRangeText(
              '  ',
              e.currentTarget.selectionStart,
              e.currentTarget.selectionEnd,
              'end',
            )
            change(e.currentTarget.value)
          }
        }}
        onChange={(e) => change(e.target.value)}
      />
      <div className="flex items-center justify-between gap-2">
        <small className={body.length > limit ? 'error' : ''}>
          {body.length.toLocaleString('en-US')} / {limit.toLocaleString('en-US')}
        </small>
        <small className="hint">
          {code ? 'Ctrl / ⌘ + Enter to send' : 'Shift + Enter for a new line'}
        </small>
        <Button
          disabled={busy || status !== 'Connected' || !body.trim() || body.length > limit}
          size="sm"
          onClick={submit}
        >
          {busy ? 'Sending…' : 'Send'}
          <Send />
        </Button>
      </div>
    </div>
  )
}
export function Chat({ client, invite }: { client: RoomClient; invite: () => void }) {
  const { data, session, emit, show, typing, pages } = client
  const { messages, before, pins } = data
  const [filter, setFilter] = useState('All')
  const [query, search] = useState('')
  const [reply, setReply] = useState<Message>()
  const [edit, setEdit] = useState<Message>()
  const [loading, load] = useState(false)
  const feed = useRef<HTMLDivElement>(null)
  const last = messages.at(-1)?.id
  useEffect(() => {
    if (reply && !messages.some((m) => m.id === reply.id)) setReply(undefined)
    if (edit && !messages.some((m) => m.id === edit.id)) setEdit(undefined)
  }, [messages, reply, edit])
  const [newCount, updateCount] = useState(0)
  const previous = useRef(last)
  useEffect(() => {
    const node = feed.current
    if (!node) return
    const newMessage = previous.current !== last && messages.some((m) => m.id === previous.current)
    previous.current = last
    if (
      !newMessage ||
      node.scrollHeight - node.scrollTop - node.clientHeight < 240 ||
      messages.at(-1)?.author.id === session.me.id
    ) {
      node.scrollTop = node.scrollHeight
      updateCount(0)
    } else updateCount((n) => n + 1)
  }, [last])
  useEffect(() => {
    const copy = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.altKey &&
        event.key.toLowerCase() === 'c' &&
        messages.length
      ) {
        event.preventDefault()
        navigator.clipboard.writeText(messages.at(-1)!.body).then(
          () => show('Latest message copied.'),
          () => show('Copy failed.'),
        )
      }
    }
    window.addEventListener('keydown', copy)
    return () => window.removeEventListener('keydown', copy)
  }, [messages, show])
  async function earlier(all = false) {
    if (loading) return
    load(true)
    const node = feed.current
    const height = node?.scrollHeight || 0
    try {
      await pages(all)
      requestAnimationFrame(() => {
        if (node && !all) node.scrollTop += node.scrollHeight - height
      })
    } catch (e) {
      show((e as Error).message)
    } finally {
      load(false)
    }
  }
  function run(event: string, payload: object) {
    void emit(event, payload).catch((e) => show(e.message))
  }
  const list = messages.filter(
    (m) =>
      (filter === 'All' || (filter === 'Code') === !!m.language) &&
      [m.body, m.title, m.filename, m.author.name].some((v) =>
        v?.toLowerCase().includes(query.toLowerCase()),
      ),
  )
  return (
    <main className="chat">
      <div className="filter">
        <label>
          <Search />
          <input
            aria-label="Search messages"
            type="search"
            placeholder="Search messages"
            value={query}
            onFocus={() => {
              if (before) void earlier(true)
            }}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="flex">
          {['All', 'Text', 'Code'].map((t) => (
            <Button
              key={t}
              aria-label={'Filter ' + t}
              variant="ghost"
              size="sm"
              aria-pressed={filter === t}
              onClick={() => {
                setFilter(t)
                if (before) void earlier(true)
              }}
            >
              {t}
            </Button>
          ))}
        </div>
      </div>
      <div
        className="feed"
        ref={feed}
        onScroll={(e) => {
          const n = e.currentTarget
          if (n.scrollHeight - n.scrollTop - n.clientHeight < 80) updateCount(0)
        }}
      >
        {before && (
          <Button
            variant="outline"
            size="sm"
            className="self-center"
            onClick={() => earlier()}
            disabled={loading}
          >
            {loading ? 'Loading…' : 'Load earlier messages'}
          </Button>
        )}
        {!list.length && !loading && (
          <div className="empty">
            <MessagesSquare />
            <h2>{messages.length ? 'No matches' : 'Your room is ready'}</h2>
            <p>
              {messages.length
                ? 'Try another search or filter.'
                : 'Share the invitation or send your first message.'}
            </p>
            {!messages.length && (
              <Button variant="outline" size="sm" onClick={invite}>
                Invite people
              </Button>
            )}
          </div>
        )}
        {list.map((m) => {
          const mine = m.author.id === session.me.id
          const original = m.reply && [...messages, ...pins].find((x) => x.id === m.reply)
          return (
            <article key={m.id} id={'m-' + m.id}>
              <div className="author">
                <span className={'avatar ' + (mine ? 'mine' : '')}>
                  {m.author.name[0].toUpperCase()}
                </span>
                <strong>{m.author.name}</strong>
                {mine && <small>You</small>}
                <small>
                  {time(m.time)} {m.edited && '· edited'}
                </small>
                {m.pinned && <Pin />}
              </div>
              {m.reply && (
                <blockquote>
                  {original
                    ? original.author.name + ' · ' + original.body
                    : 'Original message unavailable'}
                </blockquote>
              )}
              {m.language ? <Snippet msg={m} /> : <RichText body={m.body} />}
              <div className="actions">
                <Icon label="Reply" onClick={() => setReply(m)}>
                  <Reply />
                </Icon>
                {!m.language && <CopyButton text={m.body} label="Copy message" />}
                <Icon
                  label={m.pinned ? 'Unpin' : 'Pin'}
                  active={!!m.pinned}
                  onClick={() => run('message:pin', { id: m.id, pinned: !m.pinned })}
                >
                  <Pin />
                </Icon>
                {mine && (
                  <>
                    <Icon label="Edit" onClick={() => setEdit(m)}>
                      <Pencil />
                    </Icon>
                    <Icon
                      label="Delete"
                      onClick={() => {
                        if (confirm('Delete this message for everyone?'))
                          run('message:delete', { id: m.id })
                      }}
                    >
                      <Trash2 />
                    </Icon>
                  </>
                )}
              </div>
            </article>
          )
        })}
      </div>
      {newCount > 0 && (
        <Button
          size="sm"
          className="self-center"
          onClick={() => {
            if (feed.current) feed.current.scrollTop = feed.current.scrollHeight
            updateCount(0)
          }}
        >
          {newCount} new ↓
        </Button>
      )}
      <div className="typing" aria-live="polite">
        {typing.length > 0 && typing.join(', ') + (typing.length === 1 ? ' is' : ' are') + ' typing…'}
      </div>
      <Composer client={client} reply={reply} cancel={() => setReply(undefined)} />
      {edit && (
        <Modal title="Edit message" close={() => setEdit(undefined)}>
          <div className="form">
            <textarea
              aria-label="Edit message"
              rows={8}
              maxLength={edit.language ? 50000 : 5000}
              value={edit.body}
              onChange={(e) => setEdit({ ...edit, body: e.target.value })}
            />
            <Button
              disabled={!edit.body.trim()}
              onClick={() =>
                emit('message:edit', { id: edit.id, body: edit.body })
                  .then(() => setEdit(undefined))
                  .catch((e) => {
                    setEdit(undefined)
                    show(e.message)
                  })
              }
            >
              Save changes
            </Button>
          </div>
        </Modal>
      )}
    </main>
  )
}
