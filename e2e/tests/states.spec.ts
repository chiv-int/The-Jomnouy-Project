import { expect, test } from '../fixtures.js'
import { WEB_URL } from '../test-env.js'

// NOTE: The Loading test is intentionally paused (no CSS selector / no app edit):
// HomeView.vue:125-129 renders SkeletonCard.vue:3 which has aria-hidden="true" and no
// accessible role or name (e.g. role="status" aria-label="Loading posts").
// Once that accessible wrapper is added, the Loading test can use getByRole('status', { name: 'Loading posts' }).

test('error panel with Try again appears on first 500, then real posts load on retry', async ({
  page,
}) => {
  // Proves: the UI shows the error panel and recovers when the user clicks "Try again".
  // Does NOT prove: the real backend handles failures properly or returns valid 500 JSON.
  let intercepted = false
  await page.route('**/posts?*', async (route) => {
    if (!intercepted && route.request().method() === 'GET') {
      intercepted = true
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 500,
          error: 'Internal Server Error',
          message: 'Internal server error',
        }),
      })
      return
    }
    await route.continue()
  })

  await page.goto('/')
  await expect(page.getByText('Something went wrong')).toBeVisible()
  const retryBtn = page.getByRole('button', { name: 'Try again' })
  await expect(retryBtn).toBeVisible()

  await retryBtn.click()
  await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toBeVisible()
  await expect(page.getByText('Something went wrong')).toHaveCount(0)
})

test('expired token gets 401 on /auth/me, clears localStorage, shows Log in, and keeps public posts visible', async ({
  browser,
}) => {
  // Proves: on startup with a rejected JWT, the frontend clears the token, shows guest UI, and still loads public posts.
  // Does NOT prove: token signature expiry math or JWT secret rotation on the server (that is covered by backend tests).
  const context = await browser.newContext({
    storageState: {
      cookies: [],
      origins: [
        {
          origin: WEB_URL,
          localStorage: [{ name: 'jomnouy-token', value: 'expired.token.value' }],
        },
      ],
    },
  })

  try {
    const page = await context.newPage()
    const meResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/auth/me') && res.request().method() === 'GET',
    )

    await page.goto('/')
    const meRes = await meResponsePromise
    expect(meRes.status()).toBe(401)

    await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible()
    await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toBeVisible()

    const storedToken = await page.evaluate(() => localStorage.getItem('jomnouy-token'))
    expect(storedToken).toBeNull()
  } finally {
    await context.close()
  }
})
