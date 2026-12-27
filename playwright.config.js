import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: 'http://127.0.0.1:4189',
    // Local page navigation can stall independently of long model calls.
    navigationTimeout: 15000,
    ...(process.env.WEBKIT
      ? { browserName: 'webkit' }
      : { channel: process.env.BROWSER_CHANNEL || 'chrome' }),
    viewport: { width: 1366, height: 900 },
  },
  webServer: {
    command: 'node server/index.js',
    url: 'http://127.0.0.1:4189',
    env: {
      PORT: '4189',
      DB_FILE: ':memory:',
      APP_ORIGIN: '',
      DATABASE_URL: '',
    },
  },
})
