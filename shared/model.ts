export const languages = {
  c: 'C',
  cpp: 'C++',
  java: 'Java',
  python: 'Python',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  html: 'HTML',
  css: 'CSS',
  sql: 'SQL',
  json: 'JSON',
  bash: 'Bash',
  text: 'Plain text',
}
export type Language = keyof typeof languages
export const durations = [15, 30, 60, 180, 360, 1440] as const
// Accept legacy invites until their rooms expire.
export const roomCodePattern = /^(?:[0-9]{4}|[A-HJ-NP-Z2-9]{8})$/
export interface Person {
  id: string
  name: string
}
export interface Room {
  id: string
  code: string
  owner: string
  created: number
  expires: number
  locked: boolean
  accepting: boolean
  protected: boolean
  people: Person[]
}
export interface Revision {
  version: number
  body: string
  author: string
  time: number
}
export interface Message {
  id: string
  author: Person
  body: string
  time: number
  edited?: number
  pinned?: boolean
  reply?: string
  language?: Language
  title?: string
  filename?: string
}
export type Page = { messages: Message[]; before?: string }
export type Snapshot = Page & {
  serverTime: number
  room: Room
  pins: Message[]
  clipboard: Revision[]
  online: string[]
}
export type Session = { id: string; token: string; me: Person }
export type Ack<T = unknown> = { ok: true; value: T } | { ok: false; error: string; status: number }
