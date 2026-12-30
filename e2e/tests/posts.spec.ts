import { expect, test } from '../fixtures.js'
import { PostDetailPage } from '../pages/PostDetailPage.js'
import { STATE } from '../test-env.js'

test('pin from menu moves post first on board and own profile, hidden on another user profile', async ({
  browser,
  memberBApi,
}) => {
  const uniqueTitle = `Pin E2E ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const post = await memberBApi.post<{ id: number; title: string }>('/posts', {
    title: uniqueTitle,
    content: 'Created by Member B for pin visibility test.',
    category: 'Question',
  })
  const memberBContext = await browser.newContext({ storageState: STATE.memberB })
  const memberAContext = await browser.newContext({ storageState: STATE.member })

  try {
    // Member B pins their own post from the detail "..." menu
    const pageB = await memberBContext.newPage()
    const detailB = new PostDetailPage(pageB)
    await detailB.goto(post.id)
    const menuB = await detailB.openOptionsMenu()
    await menuB.getByRole('menuitem', { name: 'Pin to my board' }).click()
    await expect(pageB.getByText('Pinned', { exact: true })).toBeVisible()

    // On the home board for Member B, the pinned post appears first
    await pageB.goto('/')
    await expect(pageB.getByRole('main').getByRole('heading', { level: 2 }).first()).toHaveText(
      post.title,
    )

    // On Member B's own profile (id 2), it appears under Pinned posts with Unpin option
    await pageB.goto('/users/2')
    await expect(pageB.getByRole('heading', { name: 'Pinned posts' })).toBeVisible()
    await expect(pageB.getByRole('link', { name: post.title }).first()).toBeVisible()

    // On Member B's profile viewed by Member A, there is NO Pin/Unpin item (only Report)
    const pageA = await memberAContext.newPage()
    await pageA.goto('/users/2')
    await pageA.getByRole('button', { name: `Options for ${post.title}` }).first().click()
    const otherProfileMenu = pageA.getByRole('menu')
    await expect(otherProfileMenu).toBeVisible()
    await expect(otherProfileMenu.getByRole('menuitem', { name: 'Report' })).toBeVisible()
    await expect(otherProfileMenu.getByRole('menuitem', { name: /Pin|Unpin/ })).toHaveCount(0)
  } finally {
    await memberBApi.delete(`/posts/${post.id}`).catch(() => undefined)
    await memberBContext.close()
    await memberAContext.close()
  }
})

test('Rent post can be closed and reopened in edit modal; Question post has no status control', async ({
  browser,
  createPost,
}) => {
  const rentPost = await createPost({ category: 'Rent' })
  const questionPost = await createPost({ category: 'Question' })
  const context = await browser.newContext({ storageState: STATE.member })

  try {
    const page = await context.newPage()
    const detail = new PostDetailPage(page)

    // Close Rent post
    await detail.goto(rentPost.id)
    let dialog = await detail.openEditDialog()
    await expect(dialog.getByRole('group', { name: 'Status' })).toBeVisible()
    await dialog.getByRole('radio', { name: 'Closed' }).check()
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText('Closed', { exact: true })).toBeVisible()

    // Reopen Rent post
    dialog = await detail.openEditDialog()
    await dialog.getByRole('radio', { name: 'Open' }).check()
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText('Closed', { exact: true })).toHaveCount(0)

    // Question post shows no Status control in edit modal
    await detail.goto(questionPost.id)
    dialog = await detail.openEditDialog()
    await expect(dialog.getByRole('group', { name: 'Status' })).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Cancel' }).click()
  } finally {
    await context.close()
  }
})
