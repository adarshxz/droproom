import type { Express, ErrorRequestHandler, RequestHandler } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import express from 'express'
import { config, origins } from '../config'
import { limit } from '../services/store'
import { failure, reject } from '../services/errors'
export function secure(app: Express) {
  app.set('trust proxy', config.proxy)
  app.enable('strict routing')
  app.enable('case sensitive routing')
  app.use(
    helmet(),
    (req, res, next) => {
      res.set('Cache-Control', 'no-store, private')
      if (req.headers.origin && !origins.includes(req.headers.origin)) reject(403, 'Origin not allowed.')
      next()
    },
    cors({ origin: origins }),
    express.json({ limit: 320000, inflate: false }),
  )
}
export const throttle =
  (scope: string, max: number): RequestHandler =>
  async (req, res, next) => {
    await limit(scope, req.ip || 'unknown', max)
    next()
  }
export const errors: ErrorRequestHandler = (err, req, res, next) => {
  const result = failure(err)
  res.status(result.status).json(result)
}
