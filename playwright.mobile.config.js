import { defineConfig } from '@playwright/test'
import base from './playwright.config.js'

const url = 'http://127.0.0.1:4192'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/mobile.audit.js',
  outputDir: 'test-results-mobile',
  workers: 2,
  timeout: 90000,
  use: {
    baseURL: url,
    reducedMotion: 'reduce',
    hasTouch: true,
    isMobile: true,
    serviceWorkers: 'block',
    navigationTimeout: 15000,
    actionTimeout: 6000,
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'Chromium',
      use: {
        browserName: 'chromium',
        channel: process.env.BROWSER_CHANNEL || 'chrome',
      },
    },
    { name: 'WebKit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    ...base.webServer,
    url,
    env: { ...base.webServer.env, PORT: '4192' },
  },
})
