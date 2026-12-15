import { it, expect, vi, afterEach } from 'vitest'
import { config } from '../server/src/config'
import { captcha } from '../server/src/services/security'
const secret = config.secret
afterEach(() => {
  config.secret = secret
  vi.unstubAllGlobals()
})
it('checks challenge presence, result and hostname before admission', async () => {
  config.secret = 'test-only'
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  await expect(captcha()).rejects.toMatchObject({ status: 403 })
  expect(fetcher).not.toHaveBeenCalled()
  const hostname = new URL(config.origin).hostname
  for (const data of [
    { success: false, hostname },
    { success: true, hostname: 'unrelated.invalid' },
  ]) {
    fetcher.mockResolvedValueOnce(Response.json(data))
    await expect(captcha('test-token')).rejects.toMatchObject({ status: 403 })
  }
  fetcher.mockResolvedValueOnce(Response.json({ success: true, hostname }))
  await expect(captcha('test-token')).resolves.toBeUndefined()
  expect(fetcher.mock.calls[0][1].body.get('response')).toBe('test-token')
})
