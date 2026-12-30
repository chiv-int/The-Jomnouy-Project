import { expect, test } from '../fixtures.js'
import { LoginPage } from '../pages/LoginPage.js'
import { ACCOUNTS, STATE } from '../test-env.js'

test('guest opening /posts/new is redirected to /login', async ({ page }) => {
  await page.goto('/posts/new')
  await expect(page).toHaveURL('/login?redirect=/posts/new')
})

test('wrong password shows an error alert and stays on /login', async ({ page }) => {
  const login = new LoginPage(page)
  await login.goto()
  await login.logIn(ACCOUNTS.member.email, 'wrong-password-1')
  await expect(page.getByRole('alert')).toContainText('Invalid email or password')
  await expect(page).toHaveURL(/\/login/)
})

test('home board paginates posts without depending on total count', async ({ page }) => {
  await page.goto('/')
  const pagination = page.getByRole('navigation', { name: 'Posts pagination' })
  await expect(pagination).toBeVisible()

  const nextBtn = pagination.getByRole('button', { name: 'Next' })
  await expect(nextBtn).toBeVisible()

  const page1Headings = page.getByRole('main').getByRole('heading', { level: 2 })
  await expect(page1Headings.first()).toBeVisible()
  const page1Titles = await page1Headings.allTextContents()

  await nextBtn.click()
  await expect(page).toHaveURL(/\?page=2/)

  const prevBtn = pagination.getByRole('button', { name: 'Previous' })
  await expect(prevBtn).toBeVisible()
  await expect(prevBtn).toBeEnabled()

  await expect(async () => {
    const page2Titles = await page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents()
    expect(page2Titles.length).toBeGreaterThan(0)
    expect(page2Titles).not.toEqual(page1Titles)
  }).toPass()
})

test.describe('logged-in member journey', () => {
  test.use({ storageState: STATE.member })

  test('member creates a post, sees validation error first, then publishes', async ({
    page,
    memberApi,
  }) => {
    const title = `Playwright bike ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    let createdPostId: number | null = null

    try {
      await page.goto('/posts/new')

      // Validation error when submitting empty form
      await page.getByRole('button', { name: 'Publish' }).click()
      await expect(page.getByText('Choose a category.')).toBeVisible()
      await expect(page.getByText('Title must be at least 3 characters.')).toBeVisible()

      // Valid create flow
      await page.getByRole('group', { name: 'Category' }).getByText('Rent', { exact: true }).click()
      await page.getByLabel(/Title/).fill(title)
      await page.getByLabel('Content').fill('Available near campus all week.')
      await page.getByRole('button', { name: 'Publish' }).click()

      await expect(page).toHaveURL('/')
      const createdLink = page.getByRole('link', { name: title })
      await expect(createdLink).toBeVisible()

      const href = await createdLink.getAttribute('href')
      const match = href?.match(/\/posts\/(\d+)/)
      if (match) createdPostId = Number(match[1])
    } finally {
      if (createdPostId !== null) {
        await memberApi.delete(`/posts/${createdPostId}`).catch(() => undefined)
      }
    }
  })

  test('member visiting /moderation is redirected home with denied notice', async ({ page }) => {
    await page.goto('/moderation')
    await expect(page).toHaveURL(/\/\?denied=1/)
    await expect(page.getByRole('alert')).toContainText(
      'You need to be a moderator to open that page.',
    )
  })
})
