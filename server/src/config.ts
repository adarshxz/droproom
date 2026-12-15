import dotenv from 'dotenv'
dotenv.config({ quiet: true })
export const prod = process.env.NODE_ENV === 'production'
const env = process.env
const number = (name: string, limit: number, fallback = limit) => {
  const n = Number(env[name] ?? fallback)
  if (!Number.isInteger(n) || n < 1 || n > limit) throw Error('Invalid ' + name)
  return n
}
export const config = {
  port: number('PORT', 65535, 4200),
  origin: env.WEB_ORIGIN || 'http://localhost:3200',
  redis: env.REDIS_URL || 'redis://127.0.0.1:6379',
  prefix: env.REDIS_PREFIX || 'drop:',
  secret: env.TURNSTILE_SECRET_KEY,
  proxy: Number(env.TRUST_PROXY_HOPS || 0),
  people: number('MAX_PARTICIPANTS', 20),
  messages: number('MAX_MESSAGES', 500),
  code: number('MAX_CODE', 50000),
  text: number('MAX_TEXT', 5000),
  history: number('MAX_REVISIONS', 10),
  minutes: number('MAX_MINUTES', 1440),
}
if (config.code < config.text) throw Error('MAX_CODE must be at least MAX_TEXT')
if (!Number.isInteger(config.proxy) || config.proxy < 0 || config.proxy > 8)
  throw Error('Invalid proxy hop count')
if (
  new URL(config.origin).origin !== config.origin ||
  (prod &&
    (!config.origin.startsWith('https://') || !config.redis.startsWith('rediss://') || !config.secret))
)
  throw Error('Provide a valid WEB_ORIGIN. Production requires HTTPS, rediss and Turnstile.')

export const origins =
  !prod && config.origin === 'http://localhost:3200'
    ? [config.origin, 'http://127.0.0.1:3200']
    : [config.origin]

// Keep existing invitations usable alongside the short production address.
if (prod && config.origin === 'https://droproom-nu.vercel.app') {
  origins.push('https://droprm.vercel.app')
}
