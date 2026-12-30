import { randomBytes } from 'node:crypto'
import { expect, test } from '../fixtures.js'
import { PostDetailPage } from '../pages/PostDetailPage.js'
import { API_URL, STATE } from '../test-env.js'

// Valid 1x1 PNG created in memory (no static fixtures needed on disk).
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

function pngFile(name: string) {
  return { name, mimeType: 'image/png', buffer: TINY_PNG }
}

function uniqueTitle(prefix: string): string {
  return `${prefix} ${Date.now()}-${randomBytes(3).toString('hex')}`
}

test('member creates post with 3 images, opens viewer, clicks Next, and picker refuses 6th image', async ({
  browser,
  memberApi,
}) => {
  const title = uniqueTitle('Three photos')
  const context = await browser.newContext({ storageState: STATE.member })
  let createdPostId: number | null = null

  try {
    const page = await context.newPage()
    await page.goto('/posts/new')

    await page.getByLabel('Sell').check()
    await page.getByLabel('Title').fill(title)
    await page.getByLabel('Content').fill('Three generated PNG photos for testing.')

    // Verify picker refuses a 6th image when 6 files are selected at once.
    const fileInput = page.getByLabel('Images (optional)')
    await fileInput.setInputFiles([
      pngFile('one.png'),
      pngFile('two.png'),
      pngFile('three.png'),
      pngFile('four.png'),
      pngFile('five.png'),
      pngFile('six.png'),
    ])
    await expect(page.getByText('six.png: maximum of 5 images reached.')).toBeVisible()
    await expect(page.getByText('5 of 5 images')).toBeVisible()

    // Remove the last two so we publish with exactly 3 images.
    await page.getByRole('button', { name: 'Remove image 5' }).click()
    await page.getByRole('button', { name: 'Remove image 4' }).click()
    await expect(page.getByText('3 of 5 images')).toBeVisible()

    const createResponsePromise = page.waitForResponse(
      (res) => res.url() === `${API_URL}/posts` && res.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Publish' }).click()
    const createResponse = await createResponsePromise
    expect(createResponse.status()).toBe(201)
    const created = (await createResponse.json()) as { id: number }
    createdPostId = created.id

    await expect(page).toHaveURL('/')
    await page.goto(`/posts/${createdPostId}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)

    // All 3 images render on the detail page.
    await expect(
      page.getByRole('img', { name: `Image 1 of 3 for the post ${title}` }),
    ).toBeVisible()
    await expect(
      page.getByRole('img', { name: `Image 2 of 3 for the post ${title}` }),
    ).toBeVisible()
    await expect(
      page.getByRole('img', { name: `Image 3 of 3 for the post ${title}` }),
    ).toBeVisible()

    // Click first image -> viewer opens -> click Next -> shows Image 2 of 3 -> Escape closes.
    await page
      .getByRole('button', { name: `Open image 1 of 3 for the post ${title}` })
      .click()
    const viewer = page.getByRole('dialog', { name: 'Image 1 of 3' })
    await expect(viewer).toBeVisible()

    await viewer.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByRole('dialog', { name: 'Image 2 of 3' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  } finally {
    await context.close()
    if (createdPostId !== null) {
      await memberApi.delete(`/posts/${createdPostId}`).catch(() => {})
    }
  }
})

test('edit modal: Cancel keeps all images, Save removes one, and other member cannot see Edit', async ({
  browser,
  createPost,
  memberApi,
}) => {
  const post = await createPost({ category: 'Rent' })

  // Upload 3 images via API fixture so the test arranges quickly and reliably.
  const form = new FormData()
  for (const name of ['a.png', 'b.png', 'c.png']) {
    form.append('images', new Blob([TINY_PNG], { type: 'image/png' }), name)
  }
  const uploadRes = await fetch(`${API_URL}/posts/${post.id}/images`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberApi.token}` },
    body: form,
  })
  expect(uploadRes.status).toBe(201)

  const ownerContext = await browser.newContext({ storageState: STATE.member })
  const otherContext = await browser.newContext({ storageState: STATE.memberB })

  try {
    // Another member cannot see Edit.
    const otherPage = await otherContext.newPage()
    const otherDetail = new PostDetailPage(otherPage)
    await otherDetail.goto(post.id)
    const otherMenu = await otherDetail.openOptionsMenu()
    await expect(otherMenu.getByRole('menuitem', { name: 'Edit' })).toHaveCount(0)

    // Owner marks 1 image removed and clicks Cancel -> all 3 remain.
    const ownerPage = await ownerContext.newPage()
    const ownerDetail = new PostDetailPage(ownerPage)
    await ownerDetail.goto(post.id)

    const cancelDialog = await ownerDetail.openEditDialog()
    await cancelDialog.getByRole('button', { name: 'Remove image 1' }).click()
    await expect(cancelDialog.getByText('2 of 5 images')).toBeVisible()
    await cancelDialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(cancelDialog).toHaveCount(0)
    await expect(
      ownerPage.getByRole('img', { name: `Image 3 of 3 for the post ${post.title}` }),
    ).toBeVisible()

    // Owner removes 1 image and clicks Save changes -> detail page shows 2.
    const saveDialog = await ownerDetail.openEditDialog()
    await saveDialog.getByRole('button', { name: 'Remove image 1' }).click()
    await saveDialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(saveDialog).toHaveCount(0)

    await expect(
      ownerPage.getByRole('img', { name: `Image 1 of 2 for the post ${post.title}` }),
    ).toBeVisible()
    await expect(
      ownerPage.getByRole('img', { name: `Image 2 of 2 for the post ${post.title}` }),
    ).toBeVisible()
    await expect(
      ownerPage.getByRole('img', { name: `Image 3 of 3 for the post ${post.title}` }),
    ).toHaveCount(0)
  } finally {
    await ownerContext.close()
    await otherContext.close()
  }
})

test('comment with an image shows its thumbnail on the post detail page', async ({
  browser,
  createPost,
}) => {
  const post = await createPost({ category: 'Question' })
  const commentText = `Photo comment ${Date.now()}-${randomBytes(3).toString('hex')}`
  const context = await browser.newContext({ storageState: STATE.member })

  try {
    const page = await context.newPage()
    const detail = new PostDetailPage(page)
    await detail.goto(post.id)

    await page.getByLabel('Add a comment').fill(commentText)
    await page.getByLabel('Images (optional)').setInputFiles(pngFile('comment-photo.png'))
    await expect(page.getByText('1 of 3 images')).toBeVisible()
    await page.getByRole('button', { name: 'Post comment' }).click()

    await expect(page.getByText(commentText)).toBeVisible()
    await expect(
      page.getByRole('img', { name: 'Image 1 of 1 for comment by Dara' }),
    ).toBeVisible()
  } finally {
    await context.close()
  }
})
