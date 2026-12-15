import { highlight } from './highlight'
import type { Language } from '../../shared/model'
// Only tokenization runs in this worker. User content is never evaluated.
self.onmessage = async ({
  data,
}: {
  data: { id: number; body: string; lang: Exclude<Language, 'text'> }
}) => {
  const { id, body, lang } = data
  try {
    const lines = await highlight(body, lang)
    self.postMessage({
      id,
      lines: lines.map((line) => line.map(({ content, color }) => ({ content, color }))),
    })
  } catch {
    self.postMessage({ id })
  }
}
