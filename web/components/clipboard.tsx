import { useState } from 'react'
import { ClipboardList, History, RotateCcw, Trash2, X } from 'lucide-react'
import { CopyButton, Icon } from './common'
import { Button } from './ui/button'
import type { RoomClient } from '@/lib/use-room'
import { time } from '@/lib/client'
export function Clipboard({ client, close }: { client: RoomClient; close: () => void }) {
  const {
    data: { clipboard },
    emit,
    status,
  } = client
  const [draft, edit] = useState<{ body: string; version: number }>()
  const [history, expand] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, show] = useState('')
  const current = clipboard[0],
    version = current?.version ?? 0
  const body = draft?.body ?? current?.body ?? ''
  const conflict = draft && draft.version !== version
  async function save(value?: string) {
    setBusy(true)
    show('')
    try {
      await emit(value === undefined ? 'clipboard:clear' : 'clipboard:update', {
        version: draft?.version ?? version,
        body: value,
      })
      edit(undefined)
    } catch (e) {
      show((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="sideTitle">
        <ClipboardList />
        Shared clipboard
        <Icon label="Close clipboard" onClick={close}>
          <X />
        </Icon>
      </div>
      <div className="flex items-center justify-between gap-1 mb-2">
        <small>{current ? current.author + ' · ' + time(current.time) : 'No updates yet'}</small>
        <CopyButton text={body} label="Copy clipboard" />
      </div>
      <textarea
        aria-label="Shared clipboard"
        placeholder="Paste text or code here…"
        value={body}
        maxLength={50000}
        disabled={busy}
        onChange={(e) => edit({ body: e.target.value, version: draft?.version ?? version })}
      />
      {conflict && (
        <div className="conflict">
          <strong>New version from {current?.author}</strong>
          <pre>{current?.body || 'Cleared'}</pre>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              edit(undefined)
              show('')
            }}
          >
            Use latest
          </Button>{' '}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              edit({ body, version })
              show('')
            }}
          >
            Keep draft
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="flex gap-2 items-center mt-3">
        <Button
          className="flex-1"
          disabled={!draft || busy || !!conflict || status !== 'Connected'}
          onClick={() => save(body)}
        >
          Update clipboard
        </Button>
        <Icon
          label="Clear clipboard"
          disabled={busy || !!draft || !current?.body}
          onClick={() => save()}
        >
          <Trash2 />
        </Icon>
      </div>
      <button className="history" aria-expanded={history} onClick={() => expand(!history)}>
        <History />
        Revision history ({clipboard.length})
      </button>
      {!history && (
        <small>Last 10 updates are kept until the room expires or closes, including cleared text.</small>
      )}
      {history &&
        clipboard.map((r, i) => (
          <div className="revision" key={r.version}>
            <div className="flex justify-between items-center">
              <small>
                {r.author} · {time(r.time)} {i === 0 && ' · Current'}
              </small>
              {i > 0 && (
                <Icon label="Restore revision" disabled={busy || !!draft} onClick={() => save(r.body)}>
                  <RotateCcw />
                </Icon>
              )}
            </div>
            <pre>{r.body || 'Cleared'}</pre>
          </div>
        ))}
    </>
  )
}
