import { NextRequest, NextResponse } from 'next/server'
export function proxy(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID())
  const api = new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4200').origin
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'nonce-" +
      nonce +
      "' 'strict-dynamic' https://challenges.cloudflare.com" +
      (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''),
    "style-src 'self' 'unsafe-inline'",
    'frame-src https://challenges.cloudflare.com',
    "img-src 'self' data:",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "connect-src 'self' " +
      api +
      ' ' +
      api.replace(/^http/, 'ws') +
      ' https://challenges.cloudflare.com' +
      (process.env.NODE_ENV === 'development' ? ' ws://localhost:*' : ''),
  ].join('; ')
  const headers = new Headers(req.headers)
  headers.set('Content-Security-Policy', csp)
  const res = NextResponse.next({ request: { headers } })
  res.headers.set('Content-Security-Policy', csp)
  res.headers.set('Cache-Control', 'private, no-store')
  return res
}
export const config = { matcher: ['/', '/room/:path*'] }
