import { defineConfig, devices } from '@playwright/test'
import { API_PORT, API_URL, E2E_DATABASE_URL, E2E_JWT_SECRET, WEB_PORT, WEB_URL } from './test-env.js'

export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  fullyParallel: true,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: WEB_URL,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
    },
  ],
  webServer: [
    {
      // Verify the DB name ends with "_e2e" BEFORE migrate deploy or db:seed can touch anything.
      command:
        'node ../e2e/scripts/assert-e2e-db.mjs && npx prisma migrate deploy && npm run db:seed && npm run start:prod',
      cwd: '../backend',
      url: `${API_URL}/users`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        PORT: String(API_PORT),
        WEB_ORIGIN: WEB_URL,
        DATABASE_URL: E2E_DATABASE_URL,
        JWT_SECRET: E2E_JWT_SECRET,
        AUTH_RATE_LIMIT: '1000',
        UPLOAD_DIR: 'uploads-e2e',
      },
    },
    {
      command: `npm run dev -- --port ${WEB_PORT} --bypass-lock`,
      cwd: '../jomnouy',
      url: WEB_URL,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        VITE_API_URL: API_URL,
        VITE_NOTIFICATION_POLL_MS: '1000',
      },
    },
  ],
})
