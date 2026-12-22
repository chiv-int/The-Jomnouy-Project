import { randomBytes } from 'node:crypto'
import { expect, test } from '../fixtures.js'
import { PostDetailPage } from '../pages/PostDetailPage.js'
import { STATE } from '../test-env.js'

test('Other report validates reason and details, then moderator sees plain-text HTML title', async ({
  browser,
  createPost,
  moderatorApi,
}) => {
  const suffix = `${Date.now()}-${randomBytes(3).toString('hex')}`
  const htmlTitle = `Check <b>x</b> ${suffix}`
  const detailsText = `Suspicious payment link ${suffix}`
  const post = await createPost({ title: htmlTitle, category: 'Sell' })

  const memberBContext = await browser.newContext({ storageState: STATE.memberB })
  const modContext = await browser.newContext({ storageState: STATE.moderator })
  let reportId: number | null = null

  try {
    const pageB = await memberBContext.newPage()
    const detailB = new PostDetailPage(pageB)
    await detailB.goto(post.id)

    const dialog = await detailB.openReportDialog()

    // Submit with no reason selected
    await dialog.getByRole('button', { name: 'Submit report' }).click()
    await expect(dialog.getByText('Choose a reason.')).toBeVisible()

    // Pick "Other" and submit with empty description
    await dialog.getByRole('radio', { name: 'Other' }).check()
    await dialog.getByRole('button', { name: 'Submit report' }).click()
    await expect(
      dialog.getByText('Please describe the problem in 5 to 300 characters.'),
    ).toBeVisible()

    // Fill details and submit
    const createReportPromise = pageB.waitForResponse(
      (res) => res.url().includes('/reports') && res.request().method() === 'POST',
    )
    await dialog.getByLabel('Tell us what is wrong').fill(detailsText)
    await dialog.getByRole('button', { name: 'Submit report' }).click()
    const reportRes = await createReportPromise
    expect(reportRes.status()).toBe(201)
    reportId = ((await reportRes.json()) as { id: number }).id

    const thanksDialog = pageB.getByRole('dialog', { name: 'Report submitted' })
    await expect(
      thanksDialog.getByText('Thank you for your report. A moderator will review it.'),
    ).toBeVisible()
    await thanksDialog.getByRole('button', { name: 'OK' }).click()
    await expect(thanksDialog).toHaveCount(0)

    // Moderator checks /moderation and sees plain-text title, reason, and details
    const pageMod = await modContext.newPage()
    await pageMod.goto('/moderation')
    const row = pageMod.getByRole('row').filter({ hasText: htmlTitle })
    await expect(row).toBeVisible()
    await expect(row).toContainText('Other')
    await expect(row).toContainText(detailsText)
    await expect(row).toContainText('<b>x</b>')
    // Must not render <b> as a real HTML bold tag inside the preview cell
    await expect(row.locator('b')).toHaveCount(0)
  } finally {
    if (reportId !== null) {
      await moderatorApi.delete(`/reports/${reportId}`).catch(() => undefined)
    }
    await memberBContext.close()
    await modContext.close()
  }
})

test('Spam and AI-generated reasons submit without needing a description', async ({
  browser,
  createPost,
  moderatorApi,
}) => {
  const post = await createPost({ category: 'Question' })
  const context = await browser.newContext({ storageState: STATE.memberB })
  const createdReportIds: number[] = []

  try {
    const page = await context.newPage()
    const detail = new PostDetailPage(page)
    await detail.goto(post.id)

    for (const radioLabel of ['Spam', 'AI-generated content'] as const) {
      const dialog = await detail.openReportDialog()
      await dialog.getByRole('radio', { name: radioLabel }).check()
      await expect(dialog.getByLabel('Tell us what is wrong')).toHaveCount(0)

      const responsePromise = page.waitForResponse(
        (res) => res.url().includes('/reports') && res.request().method() === 'POST',
      )
      await dialog.getByRole('button', { name: 'Submit report' }).click()
      const res = await responsePromise
      expect(res.status()).toBe(201)
      createdReportIds.push(((await res.json()) as { id: number }).id)

      const thanksDialog = page.getByRole('dialog', { name: 'Report submitted' })
      await expect(
        thanksDialog.getByText('Thank you for your report. A moderator will review it.'),
      ).toBeVisible()
      await thanksDialog.getByRole('button', { name: 'OK' }).click()
      await expect(thanksDialog).toHaveCount(0)
    }
  } finally {
    for (const id of createdReportIds) {
      await moderatorApi.delete(`/reports/${id}`).catch(() => undefined)
    }
    await context.close()
  }
})
