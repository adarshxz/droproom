import { useState, useEffect, useRef } from 'react'
import Script from 'next/script'
import { ArrowRight, LoaderCircle } from 'lucide-react'
import { Button } from './ui/button'
import { Modal } from './common'
import { durations, type Session } from '../../shared/model'
import { key, minutes, request } from '@/lib/client'
const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
type Turnstile = {
  render: (el: HTMLElement, args: object) => string
  remove: (id: string) => void
  reset: (id: string) => void
}
declare global {
  interface Window {
    turnstile?: Turnstile
  }
}
export function Entry({ code, close }: { code: string | null; close: () => void }) {
  const join = code !== null
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [captcha, setCaptcha] = useState('')
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const widget = useRef<HTMLDivElement>(null)
  const id = useRef('')
  useEffect(() => {
    if (!ready || !window.turnstile || !widget.current) return
    id.current = window.turnstile.render(widget.current, {
      sitekey,
      callback: setCaptcha,
      size: 'flexible',
      'expired-callback': () => setCaptcha(''),
      'error-callback': () => setError('Security check unavailable. Please reload.'),
    })
    return () => window.turnstile?.remove(id.current)
  }, [ready])
  async function submit(form: HTMLFormElement) {
    const data = Object.fromEntries(new FormData(form))
    setError('')
    setBusy(true)
    const timer = setTimeout(() => setSlow(true), 3000)
    try {
      const result = await request<Session>(join ? '/rooms/join' : '/rooms', 'POST', {
        nickname: data.nickname,
        password: data.password,
        ...(join ? { code } : { minutes: Number(data.minutes) }),
        captcha,
      })
      sessionStorage.setItem(key, JSON.stringify({ id: result.id, token: result.token, me: result.me }))
      form.reset()
      location.replace('/room')
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
      setSlow(false)
      if (sitekey) {
        setCaptcha('')
        window.turnstile?.reset(id.current)
      }
    } finally {
      clearTimeout(timer)
    }
  }
  return (
    <Modal
      title={join ? 'Join room ' + code : 'Create a room'}
      close={() => {
        if (!busy) close()
      }}
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          void submit(e.currentTarget)
        }}
      >
        <label>
          Nickname <small>Optional</small>
          <input
            autoFocus
            name="nickname"
            placeholder="Generate a random nickname"
            maxLength={32}
            autoComplete="off"
          />
        </label>
        {!join && (
          <label>
            Room lifetime
            <select name="minutes" defaultValue="60">
              {durations.map((n) => (
                <option key={n} value={n}>
                  {minutes(n)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Room password <small>{join ? 'If required' : 'Optional'}</small>
          <input
            name="password"
            type="password"
            maxLength={128}
            placeholder={join ? 'Enter password' : 'Leave blank for code-only access'}
            autoComplete="new-password"
          />
        </label>
        {sitekey && (
          <>
            <Script
              src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
              onReady={() => setReady(true)}
              onError={() => setError('Security check failed to load.')}
            />
            <div ref={widget} />
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {slow && <p role="status">Waiting for the server to wake up…</p>}
        <Button
          size="lg"
          variant={join ? 'secondary' : 'default'}
          disabled={busy || (!!sitekey && !captcha)}
        >
          {busy ? <LoaderCircle className="animate-spin" /> : null}
          {join ? 'Join Room' : 'Create Room'} <ArrowRight />
        </Button>
      </form>
    </Modal>
  )
}
