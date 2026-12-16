'use client'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Plus,
  ShieldCheck,
  CircleHelp,
  Timer,
  Users,
  LockKeyhole,
  Hash,
} from 'lucide-react'
import { Brand, Theme, Modal } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Entry } from '@/components/entry'
import { Art } from '@/components/art'
import { roomCodePattern } from '../../shared/model'
import { key as sessionKey } from '@/lib/client'

function normalize(input: string) {
  const value = input.trim().split(/[#/]/).pop() || ''
  return value.replace(/[\s-]/g, '').toUpperCase()
}
export default function Home() {
  const [panel, setPanel] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [resume, setResume] = useState(false)
  function join(raw: string) {
    const normalized = normalize(raw)
    if (!roomCodePattern.test(normalized)) {
      setError('Enter a valid 4-digit room code.')
      return
    }
    setCode(normalized)
    setPanel('join')
  }
  useEffect(() => {
    if (location.hash) {
      join(location.hash)
      history.replaceState(null, '', '/')
    }
    setResume(!!sessionStorage.getItem(sessionKey))
  }, [])
  const close = () => setPanel('')
  return (
    <div className="home">
      <header>
        <div className="containerRow">
          <Brand />
          <div className="flex items-center gap-3 sm:gap-5">
            {resume && (
              <a href="/room" className="link">
                Resume room
              </a>
            )}
            <button className="help" onClick={() => setPanel('How it works')}>
              <CircleHelp />
              <span>How it works</span>
            </button>
            <i />
            <Theme />
          </div>
        </div>
      </header>
      <main className="landing">
        <div className="hero">
          <div className="eyebrow">
            <span className="dot" /> Real-time sharing
          </div>
          <h1>
            Share anything textual.
            <br />
            <em>Sign into nothing.</em>
          </h1>
          <p>Send text, code, and clipboard content across devices in seconds.</p>
        </div>
        <div className="choices">
          <section className="choice create">
            <Art />
            <h2>Create a room</h2>
            <p>Start a private room and invite others.</p>
            <Button size="lg" className="w-full" onClick={() => setPanel('create')}>
              <Plus />
              Create Room
            </Button>
          </section>
          <section className="choice join">
            <Art join />
            <h2>Join a room</h2>
            <p>Enter your 4-digit code to connect.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                join(code)
              }}
            >
              <div className="codeField">
                <Hash />
                <input
                  aria-label="Room code"
                  placeholder="4-digit code"
                  inputMode="numeric"
                  autoComplete="off"
                  spellCheck={false}
                  value={code}
                  onChange={(e) => {
                    setError('')
                    setCode(normalize(e.target.value))
                  }}
                />
              </div>
              <Button variant="secondary" size="lg">
                Join Room <ArrowRight />
              </Button>
            </form>
            {error && (
              <small className="error" role="alert">
                {error}
              </small>
            )}
          </section>
        </div>
        <div className="benefits">
          <span>
            <LockKeyhole />
            Private rooms
          </span>
          <b />
          <span>
            <Timer />
            Auto-expiring
          </span>
          <b />
          <span>
            <Users />
            Up to 20 people
          </span>
        </div>
      </main>
      <footer>
        <div className="containerRow">
          <span>© {new Date().getFullYear()} DropRoom</span>
          <div className="creator">
            <span>
              Created by <strong>Adarsh Singh</strong>
            </span>
            <a
              className="link"
              href="https://github.com/adarshxz"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Adarsh Singh on GitHub (opens in a new tab)"
            >
              GitHub <ArrowUpRight aria-hidden="true" />
            </a>
          </div>
          <button onClick={() => setPanel('Privacy & storage')}>
            <ShieldCheck />
            Privacy &amp; storage
          </button>
        </div>
      </footer>
      {(panel === 'join' || panel === 'create') && (
        <Entry code={panel === 'join' ? code : null} close={close} />
      )}
      {panel.startsWith('How') && (
        <Modal title={panel} close={close}>
          <div className="form info">
            <h3>1. Create a room</h3>
            <p>
              Choose a lifetime and an optional password. Leave the nickname blank for a random name.
            </p>
            <h3>2. Connect your devices</h3>
            <p>
              Share the code, invitation link or QR. Anyone with the invitation and required password can
              join from any network.
            </p>
            <h3>3. Share in real time</h3>
            <p>
              Send messages, format code or update the shared clipboard. Use Leave &amp; Clear Session
              before leaving a public computer.
            </p>
            <Button onClick={() => setPanel('Privacy & storage')} variant="outline">
              Privacy &amp; storage
            </Button>
          </div>
        </Modal>
      )}
      {panel.startsWith('Privacy') && (
        <Modal title={panel} close={close}>
          <div className="form info">
            <p>
              DropRoom processes messages and clipboard content on the server. They are temporarily
              stored in Redis until the room closes or expires. This is not end-to-end encrypted. Avoid
              sharing secrets.
            </p>
            <p>
              Rooms expire after one hour by default, with a maximum lifetime of 24 hours. Clipboard
              history includes cleared content until it rotates out or the room ends.
            </p>
            <p>
              Your tab holds a temporary session token. Leave &amp; Clear Session revokes it. Copies,
              downloads, and exports stay on the devices that made them.
            </p>
            <p>Cloudflare Turnstile checks for abuse when enabled. We use no advertising trackers.</p>
          </div>
        </Modal>
      )}
    </div>
  )
}
