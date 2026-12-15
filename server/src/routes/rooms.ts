import type { Express } from 'express'
import { controller } from '../controllers/rooms'
import { throttle } from '../middleware/security'
import type { Hub } from '../sockets/hub'
export function routes(app: Express, hub: Hub) {
  const c = controller(hub)
  app.post('/rooms', throttle('create', 15), c.create)
  app.post('/rooms/join', throttle('join', 45), c.join)
  app.use('/rooms', throttle('api', 600))
  app.get(['/rooms/:id', '/rooms/:id/messages', '/rooms/:id/session'], c.session)
  app.patch('/rooms/:id', c.session)
  app.delete(['/rooms/:id', '/rooms/:id/session'], c.session)
}
