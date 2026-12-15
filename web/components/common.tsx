'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X, Sun, Moon, Check, Copy } from 'lucide-react'
import { Button } from './ui/button'
export function Brand() {
  return (
    <span className="brand">
      <svg width="33" height="35" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path d="m3 22 15 8 15-8v5l-15 8-15-8zm0-8 15 8 15-8v5l-15 8-15-8z" fill="currentColor" />
        <path d="M3 10 18 2l15 8-15 8z" fill="currentColor" />
      </svg>
      DropRoom
    </span>
  )
}
export function Icon({
  label,
  children,
  onClick,
  active,
  disabled,
}: {
  label: string
  children: ReactNode
  onClick: () => void
  active?: boolean
  disabled?: boolean
}) {
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
export function Theme() {
  const [light, set] = useState(false)
  function change(v: boolean) {
    set(v)
    document.documentElement.classList.toggle('light', v)
  }
  useEffect(() => {
    change(localStorage.getItem('theme') === 'light')
  }, [])
  return (
    <Icon
      label={light ? 'Dark theme' : 'Light theme'}
      onClick={() => {
        localStorage.setItem('theme', light ? 'dark' : 'light')
        change(!light)
      }}
    >
      {light ? <Moon /> : <Sun />}
    </Icon>
  )
}
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <div className="flex items-center justify-between mb-5">
          <h2>{title}</h2>
          <Icon label="Close" onClick={close}>
            <X />
          </Icon>
        </div>
        {children}
      </section>
    </dialog>
  )
}
export function CopyButton({
  text,
  label = 'Copy',
  show = false,
}: {
  text: string
  label?: string
  show?: boolean
}) {
  const [state, set] = useState('')
  return (
    <Button
      type="button"
      variant="ghost"
      size={show ? 'sm' : 'icon'}
      aria-label={state || label}
      title={state || label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          set('Copied')
        } catch {
          set('Copy failed')
        }
        setTimeout(() => set(''), 1800)
      }}
    >
      {state === 'Copied' ? <Check /> : <Copy />}
      {(show || state === 'Copy failed') && (state || label)}
    </Button>
  )
}
