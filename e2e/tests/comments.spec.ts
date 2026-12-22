import { randomBytes } from 'node:crypto'
import { expect, test } from '../fixtures.js'
import { PostDetailPage } from '../pages/PostDetailPage.js'
import { STATE } from '../test-env.js'

test('reply shows "replying to @username" indented; deleting parent removes replies', async ({
  browser,
  createPost,
}) => {
  const suffix = `${Date.now()}-${randomBytes(3).toString('hex')}`
  const parentText = `Parent comment ${suffix}`
  const replyText = `Child reply ${suffix}`
  const post = await createPost({ category: 'Question' })
  const context = await browser.newContext({ storageState: STATE.member })

  try {
    const page = await context.newPage()
    const detail = new PostDetailPage(page)
    await detail.goto(post.id)

    // Create parent comment
    await page.getByLabel('Add a comment').fill(parentText)
    await page.getByRole('button', { name: 'Post comment' }).click()
    await expect(page.getByText(parentText)).toBeVisible()

    // Open Reply box and submit reply
    await page.getByRole('button', { name: 'Reply', exact: true }).click()
    await page.getByLabel('Reply to @dara').fill(replyText)
    await page.getByRole('button', { name: 'Post reply' }).click()

    await expect(page.getByText(replyText)).toBeVisible()
    await expect(page.getByText('↳ replying to @dara')).toBeVisible()

    // Confirm reply is visually indented further than parent comment
    const parentMargin = await page.getByText(parentText).evaluate((el) => {
      const box = el.parentElement
      return box ? parseFloat(getComputedStyle(box).marginLeft) : 0
    })
    const replyMargin = await page.getByText(replyText).evaluate((el) => {
      const box = el.parentElement
      return box ? parseFloat(getComputedStyle(box).marginLeft) : 0
    })
    expect(replyMargin).toBeGreaterThan(parentMargin)

    // Delete parent comment -> both parent and child reply are removed
    await page.getByRole('button', { name: 'Comment options' }).first().click()
    await page.getByRole('menu').getByRole('menuitem', { name: 'Delete' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Delete' }).click()

    await expect(page.getByText(parentText)).toHaveCount(0)
    await expect(page.getByText(replyText)).toHaveCount(0)
    await expect(page.getByText('No comments yet.')).toBeVisible()
  } finally {
    await context.close()
  }
})
