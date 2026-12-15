import { z } from 'zod'
import { durations, languages, alphabet, type Language } from '../../../shared/model'
import { config } from '../config'
export const uuid = z.string().uuid()
export const credentials = z.strictObject({ id: uuid, token: z.string().regex(/^[\da-f]{64}$/) })
const name = z
  .string()
  .trim()
  .max(32)
  .regex(/^[\p{L}\p{M}\p{N} _.-]*$/u)
const minutes = z.union(durations.map((n) => z.literal(n))).refine((n) => n <= config.minutes)
export const entry = z.strictObject({
  nickname: name.optional(),
  password: z.string().max(128).optional(),
  captcha: z.string().max(2048).optional(),
})
export const create = entry.extend({ minutes: minutes.optional() })
export const join = entry.extend({
  code: z
    .string()
    .toUpperCase()
    .regex(new RegExp('^[' + alphabet + ']{8}$')),
})
export const settings = z
  .strictObject({
    locked: z.boolean().optional(),
    accepting: z.boolean().optional(),
    minutes: minutes.optional(),
    regenerate: z.literal(true).optional(),
    clear: z.literal(true).optional(),
  })
  .refine((x) => Object.keys(x).length > 0)
export const page = z.strictObject({ before: uuid.optional() })
const body = z
  .string()
  .max(config.code)
  .refine((x) => !!x.trim())
export const send = z
  .strictObject({
    id: uuid,
    body,
    reply: uuid.optional(),
    language: z.enum(Object.keys(languages) as [Language, ...Language[]]).optional(),
    title: z.string().trim().max(80).optional(),
    filename: z
      .string()
      .regex(/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,99}$/)
      .optional(),
  })
  .refine((x) => !!x.language || (!x.title && !x.filename && x.body.length <= config.text))
const version = z.number().int().nonnegative()
export const events = {
  'room:join': z.strictObject({}),
  'room:leave': z.strictObject({}),
  'room:close': z.strictObject({}),
  'room:lock': z.strictObject({ locked: z.boolean() }),
  'message:send': send,
  'message:edit': z.strictObject({ id: uuid, body }),
  'message:delete': z.strictObject({ id: uuid }),
  'message:pin': z.strictObject({ id: uuid, pinned: z.boolean() }),
  'clipboard:update': z.strictObject({ version, body: z.string().max(config.code) }),
  'clipboard:clear': z.strictObject({ version }),
  'participant:typing': z.strictObject({ typing: z.boolean() }),
  'participant:remove': z.strictObject({ id: uuid }),
}
