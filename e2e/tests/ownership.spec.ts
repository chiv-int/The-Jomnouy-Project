import { expect, test } from '../fixtures.js'
import { PostDetailPage } from '../pages/PostDetailPage.js'
import { API_URL, STATE } from '../test-env.js'

test('menu permissions differ for owner, other member, and moderator', async ({
  browser,
  createPost,
}) => {
  const post = await createPost({ category: 'Rent' })

  const memberAContext = await browser.newContext({ storageState: STATE.member })
  const memberBContext = await browser.newContext({ storageState: STATE.memberB })
  const modContext = await browser.newContext({ storageState: STATE.moderator })

  try {
    // Member B sees Pin and Report, never Edit or Delete
    const pageB = await memberBContext.newPage()
    const detailB = new PostDetailPage(pageB)
    await detailB.goto(post.id)
    const menuB = await detailB.openOptionsMenu()
    await expect(menuB.getByRole('menuitem', { name: 'Pin to my board' })).toBeVisible()
    await expect(menuB.getByRole('menuitem', { name: 'Report' })).toBeVisible()
    await expect(menuB.getByRole('menuitem', { name: 'Edit' })).toHaveCount(0)
    await expect(menuB.getByRole('menuitem', { name: 'Delete' })).toHaveCount(0)

    // Member A (owner) sees Pin, Edit, and Delete, never Report
    const pageA = await memberAContext.newPage()
    const detailA = new PostDetailPage(pageA)
    await detailA.goto(post.id)
    const menuA = await detailA.openOptionsMenu()
    await expect(menuA.getByRole('menuitem', { name: 'Pin to my board' })).toBeVisible()
    await expect(menuA.getByRole('menuitem', { name: 'Edit' })).toBeVisible()
    await expect(menuA.getByRole('menuitem', { name: 'Delete' })).toBeVisible()
    await expect(menuA.getByRole('menuitem', { name: 'Report' })).toHaveCount(0)

    // Moderator sees Delete (and Report + Pin), never Edit
    const pageMod = await modContext.newPage()
    const detailMod = new PostDetailPage(pageMod)
    await detailMod.goto(post.id)
    const menuMod = await detailMod.openOptionsMenu()
    await expect(menuMod.getByRole('menuitem', { name: 'Delete' })).toBeVisible()
    await expect(menuMod.getByRole('menuitem', { name: 'Edit' })).toHaveCount(0)
  } finally {
    await memberAContext.close()
    await memberBContext.close()
    await modContext.close()
  }
})

test('owner deletes their own post through confirmation modal and API returns 404', async ({
  browser,
  createPost,
}) => {
  const post = await createPost({ category: 'Sell' })
  const context = await browser.newContext({ storageState: STATE.member })

  try {
    const page = await context.newPage()
    const detail = new PostDetailPage(page)
    await detail.goto(post.id)

    const dialog = await detail.openDeleteDialog()
    await dialog.getByRole('button', { name: 'Delete' }).click()

    await expect(page).toHaveURL('/')
    await expect(page.getByRole('link', { name: post.title })).toHaveCount(0)

    const res = await fetch(`${API_URL}/posts/${post.id}`)
    expect(res.status).toBe(404)
  } finally {
    await context.close()
  }
})

test('owner edits title: Cancel discards draft, Save trims leading and trailing spaces', async ({
  browser,
  createPost,
}) => {
  const post = await createPost({ category: 'Help' })
  const trimmedTitle = `Trimmed ${post.title}`
  const context = await browser.newContext({ storageState: STATE.member })

  try {
    const page = await context.newPage()
    const detail = new PostDetailPage(page)
    await detail.goto(post.id)

    // Cancel discards edits (no draft kept)
    const cancelDialog = await detail.openEditDialog()
    await cancelDialog.getByLabel('Title').fill('Unsaved draft title')
    await cancelDialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(cancelDialog).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(post.title)

    // Reopening starts fresh from saved post title, then Save trims whitespace
    const saveDialog = await detail.openEditDialog()
    await expect(saveDialog.getByLabel('Title')).toHaveValue(post.title)
    await saveDialog.getByLabel('Title').fill(`   ${trimmedTitle}   `)
    await saveDialog.getByRole('button', { name: 'Save changes' }).click()

    await expect(saveDialog).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(trimmedTitle)

    const res = await fetch(`${API_URL}/posts/${post.id}`)
    expect(res.status).toBe(200)
    const saved = (await res.json()) as { title: string }
    expect(saved.title).toBe(trimmedTitle)
  } finally {
    await context.close()
  }
})

test('API rejects PATCH and DELETE of member A post by member B (403/404) and post remains', async ({
  createPost,
  memberBApi,
}) => {
  const post = await createPost({ category: 'Question' })

  const patchRes = await fetch(`${API_URL}/posts/${post.id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${memberBApi.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: 'Unauthorized overwrite' }),
  })
  expect([403, 404]).toContain(patchRes.status)

  const deleteRes = await fetch(`${API_URL}/posts/${post.id}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${memberBApi.token}`,
    },
  })
  expect([403, 404]).toContain(deleteRes.status)

  const getRes = await fetch(`${API_URL}/posts/${post.id}`)
  expect(getRes.status).toBe(200)
  const stillThere = (await getRes.json()) as { title: string }
  expect(stillThere.title).toBe(post.title)
})
