import type { Request, Response } from 'express'
import type { Hub } from '../sockets/hub'
import { authorize, limit, save, serial, visible } from '../services/store'
import { captcha } from '../services/security'
import { createRoom, history, joinRoom, updateSettings } from '../services/rooms'
import * as schema from '../validators/input'
export const controller = (hub: Hub) => ({
  async create(req: Request, res: Response) {
    const input = schema.create.parse(req.body)
    await captcha(input.captcha)
    res.status(201).json(await createRoom(input))
  },
  async join(req: Request, res: Response) {
    const input = schema.join.parse(req.body)
    await captcha(input.captcha)
    if (input.password) await limit('password', input.code, 40)
    res.json(await joinRoom(input, req.ip || 'unknown'))
  },
  async session(req: Request, res: Response) {
    const { id, token } = schema.credentials.parse({
      id: req.params.id,
      token: req.headers.authorization?.match(/^Bearer ([a-f0-9]+)$/)?.[1],
    })
    await serial(id, async () => {
      const { s, me } = await authorize(
        id,
        token,
        req.method === 'PATCH' || (req.method === 'DELETE' && !req.path.endsWith('/session')),
      )
      if (req.method === 'PATCH') {
        const input = schema.settings.parse(req.body)
        await updateSettings(s, input)
        hub.settings(s, input.clear)
        res.json(visible(s))
      } else if (req.method === 'DELETE') {
        if (req.path.endsWith('/session')) await hub.remove(s, me.id)
        else {
          await save(s, { close: true })
          hub.end(id)
        }
        res.status(204).end()
      } else if (req.path.endsWith('/messages'))
        res.json(await history(s, schema.page.parse(req.query).before))
      else if (req.path.endsWith('/session')) res.json(me)
      else res.json(visible(s))
    })
  },
})
