import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5182'

export default defineConfig({
  testDir: './tests',
  use: { baseURL, channel: process.env.ASKFLOW_BROWSER_CHANNEL },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'mobile',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @askflow/web dev --port 5182 --strictPort',
      url: baseURL,
    },
    {
      command: 'node apps/server/src/main.ts',
      url: 'http://127.0.0.1:5183',
      env: {
        ASKFLOW_PORT: '5183',
        ASKFLOW_ENDPOINT: 'http://127.0.0.1:5183',
        ASKFLOW_API_KEY: 'test-only-local-key',
        ASKFLOW_DB_PATH: ':memory:',
      },
    },
  ],
})
