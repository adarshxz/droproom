import type { Session } from '../../shared/model'
export const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4200'
export class RequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}
export async function request<T>(
  path: string,
  method = 'GET',
  data?: unknown,
  session?: Session,
): Promise<T> {
  const response = await fetch(api + (session ? '/rooms/' + session.id : '') + path, {
    method,
    headers: {
      ...(data ? { 'Content-Type': 'application/json' } : {}),
      ...(session ? { Authorization: 'Bearer ' + session.token } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(method === 'DELETE' && path === '/session' ? 6000 : 65000),
  }).catch(() => {
    throw new RequestError('Cannot reach the server. Check your connection and retry.', 503)
  })
  if (response.status === 204) return undefined as T
  const value = await response.json().catch(() => null)
  if (!response.ok || !value)
    throw new RequestError(
      typeof value?.error === 'string'
        ? value.error
        : 'Server unavailable. Check the API address and retry.',
      response.status,
    )
  return value
}
export function download(name: string, body: string) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }))
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export const time = (n: number) =>
  new Date(n).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
export function minutes(n: number) {
  return n < 60 ? n + ' minutes' : n === 60 ? '1 hour' : n / 60 + ' hours'
}
export const key = 'droproom-session'
