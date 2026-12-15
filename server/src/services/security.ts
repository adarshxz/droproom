import { randomBytes, randomInt, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { alphabet } from '../../../shared/model'
import { config, origins } from '../config'
import { reject } from './errors'
export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
export const code = () => Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join('')
export const token = () => randomBytes(32).toString('hex')
export function nickname() {
  const pick = (a: string[]) => a[randomInt(a.length)]
  return (
    pick(['Swift', 'Lunar', 'Happy', 'Quiet', 'Bright', 'Cosmic', 'Nimble']) +
    ' ' +
    pick(['Otter', 'Finch', 'Panda', 'Gecko', 'Fox', 'Koala', 'Owl']) +
    ' ' +
    randomInt(10, 100)
  )
}
let hashing = 0
export async function passwordHash(password: string, salt = randomBytes(16).toString('hex')) {
  if (hashing >= 4) reject(429, 'Server busy. Please retry.')
  hashing++
  try {
    const key = await new Promise<Buffer>((resolve, fail) =>
      scrypt(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (e, k) =>
        e ? fail(e) : resolve(k),
      ),
    )
    return salt + '.' + key.toString('hex')
  } finally {
    hashing--
  }
}
export async function verify(hash: string, pass = '') {
  if (
    !pass ||
    !timingSafeEqual(Buffer.from(hash), Buffer.from(await passwordHash(pass, hash.split('.')[0])))
  )
    reject(403, 'Password required or incorrect.')
}
export async function captcha(response = '') {
  if (!config.secret) return
  if (!response) reject(403, 'Complete the security check.')
  const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: config.secret, response }),
    signal: AbortSignal.timeout(8000),
  })
  const data = (await result.json()) as { success: boolean; hostname: string }
  if (!data.success || !origins.some((origin) => data.hostname === new URL(origin).hostname))
    reject(403, 'Security check failed. Please try again.')
}
