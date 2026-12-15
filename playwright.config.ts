import { defineConfig } from '@playwright/test'
const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3200'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 80000,
  expect: { timeout: 15000 },
  use: { baseURL, channel: process.env.CHROME_CHANNEL || undefined },
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: 'npm run dev',
        url: 'http://localhost:3200',
        reuseExistingServer: true,
        timeout: 120000,
      },
})
