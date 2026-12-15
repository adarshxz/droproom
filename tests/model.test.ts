import { it, expect, describe } from 'vitest'
import { detect } from '../web/lib/language'
import { send, join, events, create } from '../server/src/validators/input'
import { randomUUID } from 'node:crypto'
import { code } from '../server/src/services/security'
describe('input boundaries', () => {
  it('accepts generated codes and rejects malformed invites and unexpected attributes', () => {
    const codes = new Set(Array.from({ length: 100 }, code))
    for (const value of codes) expect(value).toMatch(/^\d{4}$/)
    expect(join.parse({ code: '0007' }).code).toBe('0007')
    expect(join.parse({ code: 'abcdefgh' }).code).toBe('ABCDEFGH')
    for (const value of codes) expect(join.parse({ code: value.toLowerCase() }).code).toBe(value)
    for (const value of ['', 'abc', '123', '12345', '12B4', 'IIIIIIII', '<script>', 'ABCDEFGHZ'])
      expect(join.safeParse({ code: value }).success).toBe(false)
    expect(create.safeParse({ owner: 'me' }).success).toBe(false)
    expect(create.safeParse({ minutes: 1441 }).success).toBe(false)
  })
  it('preserves code verbatim and enforces all payload boundaries', () => {
    const id = randomUUID(),
      body = '  // <script>alert("x")</script>\n\t😃\n'
    expect(send.parse({ id, body, language: 'cpp' }).body).toBe(body)
    for (const input of [
      { body: ' ' },
      { body: 'a'.repeat(5001) },
      { body: 'a'.repeat(50001), language: 'c' },
      { body, language: 'js' },
      { body, language: 'c', filename: '../bad' },
      { body, author: { name: 'fake' } },
    ])
      expect(send.safeParse({ id, ...input }).success).toBe(false)
    expect(events['clipboard:update'].safeParse({ body, version: -1 }).success).toBe(false)
  })
  it('recognizes every supported language', () => {
    for (const [lang, example] of Object.entries({
      c: '#include <stdio.h>',
      cpp: 'std::cout',
      java: 'public class App {}',
      python: 'def hi():',
      javascript: 'let i=0',
      typescript: 'const i: number = 1',
      html: '<p>hi</p>',
      css: 'body { color:red }',
      sql: 'SELECT * FROM x',
      json: '{"test":1}',
      bash: '#!/bin/bash',
      text: 'hi there',
    }))
      expect(detect(example)).toBe(lang)
    expect(detect('', 'foo.py')).toBe('python')
  })
})
