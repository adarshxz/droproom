import type { Language } from '../../shared/model'
export type Tokens = { content: string; color?: string }[][]
type Job = { id: number; body: string; lang: Exclude<Language, 'text'>; done: (lines: Tokens) => void }
let seq = 0
let worker: Worker | undefined
let timer: number
let active: Job | undefined
const queue: Job[] = []
function next() {
  if (active || !queue.length) return
  active = queue.shift()!
  try {
    if (!worker) {
      worker = new Worker(new URL('./highlight.worker.ts', import.meta.url))
      worker.onmessage = ({ data }) => {
        if (data.id !== active?.id) return
        clearTimeout(timer)
        if (data.lines) active?.done(data.lines)
        active = undefined
        next()
      }
      worker.onerror = reset
    }
    timer = window.setTimeout(reset, 6000)
    const { id, body, lang } = active
    worker.postMessage({ id, body, lang })
  } catch {
    reset()
  }
}
function reset() {
  clearTimeout(timer)
  worker?.terminate()
  worker = undefined
  active = undefined
  next()
}
export function tokenize(body: string, lang: Job['lang'], done: Job['done']) {
  const job = { id: ++seq, body, lang, done }
  queue.push(job)
  next()
  return () => {
    const index = queue.indexOf(job)
    if (index !== -1) queue.splice(index, 1)
    if (active === job) job.done = () => {}
  }
}
