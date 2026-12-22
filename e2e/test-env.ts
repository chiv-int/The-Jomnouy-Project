// Shared settings for Playwright E2E tests.
// Uses dedicated ports (3100 / 5174) and database (jomnouy_e2e) so dev servers and data are never touched.
export const API_PORT = 3100
export const WEB_PORT = 5174
export const API_URL = `http://localhost:${API_PORT}`
export const WEB_URL = `http://localhost:${WEB_PORT}`

export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5433/jomnouy_e2e?schema=public'

export const E2E_JWT_SECRET =
  process.env.E2E_JWT_SECRET ?? 'jomnouy_playwright_jwt_secret_0123456789abcdef'

export const ACCOUNTS = {
  member: {
    email: 'dara@example.com',
    password: 'member123',
    username: 'dara',
    displayName: 'Dara',
  },
  memberB: {
    email: 'sophea@example.com',
    password: 'member123',
    username: 'sophea',
    displayName: 'Sophea',
  },
  moderator: {
    email: 'moderator@example.com',
    password: 'moderator123',
    username: 'moderator',
    displayName: 'Moderator',
  },
} as const

export const STATE = {
  member: 'playwright/.auth/member.json',
  memberB: 'playwright/.auth/member-b.json',
  moderator: 'playwright/.auth/moderator.json',
} as const
