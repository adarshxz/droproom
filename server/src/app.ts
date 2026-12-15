import express from 'express'
import { createServer } from 'node:http'
import { hub } from './sockets/hub'
import { routes } from './routes/rooms'
import { errors, secure } from './middleware/security'
import { db } from './services/store'
export function application() {
  const app = express()
  const http = createServer(app)
  const sockets = hub(http)
  secure(app)
  let healthyUntil = 0
  app.get('/health', async (req, res) => {
    if (Date.now() > healthyUntil || db.status !== 'ready') {
      await db.ping()
      healthyUntil = Date.now() + 30000
    }
    res.json({ ok: true })
  })
  routes(app, sockets)
  app.use(errors)
  return { http, io: sockets.io }
}
