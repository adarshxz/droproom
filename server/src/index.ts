import { config, prod } from './config'
import { application } from './app'
application().http.listen(config.port, prod ? '0.0.0.0' : '127.0.0.1', () =>
  console.log('DropRoom API listening on ' + config.port),
)
