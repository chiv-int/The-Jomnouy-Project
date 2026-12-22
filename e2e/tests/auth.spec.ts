import { randomBytes } from 'node:crypto'
import { expect, test } from '../fixtures.js'
import { LoginPage } from '../pages/LoginPage.js'
import { STATE } from '../test-env.js'

test('empty login form shows field errors and sends no /auth/ request', async ({ page }) => {
  const authRequests: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/auth/')) {
      authRequests.push(`${req.method()} ${req.url()}`)
    }
  })

  const login = new LoginPage(page)
  await login.goto()
  await page.getByRole('button', { name: 'Log in' }).click()

  await expect(page.getByText('Enter a valid email address.')).toBeVisible()
  await expect(page.getByText('Enter your password.')).toBeVisible()
  expect(authRequests).toEqual([])
})

test('registers a new account with unique email and username and shows logged-in header', async ({
  page,
}) => {
  const suffix = `${Date.now().toString().slice(-6)}${randomBytes(2).toString('hex')}`
  const username = `e2e_${suffix}`
  const email = `${username}@example.com`

  await page.goto('/signup')
  await page.getByLabel('Display name').fill(`E2E User ${suffix}`)
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.getByLabel('Confirm password').fill('password123')
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page).toHaveURL('/')
  await expect(page.getByRole('link', { name: '+ New post' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible()
})

test.describe('logout flow', () => {
  test.use({ storageState: STATE.member })

  test('logging out restores Log in button and redirects /posts/new to login', async ({
    page,
  }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Account menu' }).click()
    await page.getByRole('menuitem', { name: 'Log out' }).click()

    await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible()
    await page.goto('/posts/new')
    await expect(page).toHaveURL('/login?redirect=/posts/new')
  })
})
