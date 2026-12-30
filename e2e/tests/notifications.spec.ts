import { randomBytes } from 'node:crypto'
import type { Browser, BrowserContext } from '@playwright/test'
import { expect, test, type ApiClient, type CreatedPost } from '../fixtures.js'
import { API_URL, STATE, WEB_URL } from '../test-env.js'

interface TestUser {
  id: number
  username: string
  displayName: string
  email: string
  password: string
  api: ApiClient
}

interface NotificationListResponse {
  items: Array<{
    id: number
    type: 'COMMENT_ON_POST' | 'REPLY_TO_COMMENT' | 'WARNING'
    message: string | null
    readAt: string | null
    actor: { id: number; username: string; displayName: string } | null
    post: { id: number; title: string } | null
    comment: { id: number; content: string } | null
  }>
  total: number
  page: number
  pageSize: number
  unreadCount: number
}

function suffix(): string {
  return `${Date.now().toString(36)}${randomBytes(3).toString('hex')}`
}

async function createUser(label: string): Promise<TestUser> {
  const tag = suffix()
  const username = `n_${label}_${tag}`.slice(0, 20).toLowerCase()
  const displayName = `User${label}${tag.slice(-4)}`
  const email = `${username}@example.com`
  const password = 'password123'

  const regRes = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, username, displayName, password }),
  })
  if (!regRes.ok) {
    throw new Error(`Register ${username} failed: HTTP ${regRes.status} ${await regRes.text()}`)
  }

  const loginRes = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!loginRes.ok) {
    throw new Error(`Login ${username} failed: HTTP ${loginRes.status} ${await loginRes.text()}`)
  }
  const { accessToken, user } = (await loginRes.json()) as {
    accessToken: string
    user: { id: number; username: string; displayName: string }
  }

  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
    if (!res.ok) {
      throw new Error(`API ${method} ${path} failed: HTTP ${res.status} ${await res.text()}`)
    }
    if (res.status === 204) return undefined as T
    return (await res.json()) as T
  }

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    email,
    password,
    api: {
      token: accessToken,
      get: (path) => request('GET', path),
      post: (path, body) => request('POST', path, body),
      patch: (path, body) => request('PATCH', path, body),
      delete: (path) => request('DELETE', path),
    },
  }
}

async function openContextAsToken(browser: Browser, token: string): Promise<BrowserContext> {
  return browser.newContext({
    storageState: {
      cookies: [],
      origins: [
        {
          origin: WEB_URL,
          localStorage: [{ name: 'jomnouy-token', value: token }],
        },
      ],
    },
  })
}

test.describe('In-app notifications & moderator warnings', () => {
  test('comment creates notification, clicking opens post and clears badge', async ({
    browser,
  }) => {
    const userA = await createUser('a')
    const userB = await createUser('b')
    const postTitle = `Notif comment ${suffix()}`
    let postId: number | null = null
    const ctxA = await openContextAsToken(browser, userA.api.token)

    try {
      const post = await userA.api.post<CreatedPost>('/posts', {
        title: postTitle,
        content: 'Testing comment notification.',
        category: 'Question',
      })
      postId = post.id

      const pageA = await ctxA.newPage()
      await pageA.goto('/')
      await expect(pageA.getByRole('button', { name: 'Notifications' })).toBeVisible()

      await userB.api.post('/comments', {
        postId: post.id,
        content: 'Hello from B!',
      })

      // Short VITE_NOTIFICATION_POLL_MS updates the bell automatically without a reload.
      const bellWithCount = pageA.getByRole('button', { name: 'Notifications, 1 unread' })
      await expect(bellWithCount).toBeVisible({ timeout: 10_000 })

      await bellWithCount.click()
      const dialog = pageA.getByRole('dialog', { name: 'Notifications' })
      await expect(dialog).toBeVisible()
      const itemBtn = dialog.getByRole('button', {
        name: new RegExp(`${userB.displayName} commented on your post “${postTitle}”`),
      })
      await expect(itemBtn).toBeVisible()

      await itemBtn.click()
      await expect(pageA).toHaveURL(new RegExp(`/posts/${post.id}#comment-`))
      await expect(pageA.getByRole('button', { name: 'Notifications' })).toBeVisible()
    } finally {
      await ctxA.close()
      if (postId !== null) await userA.api.delete(`/posts/${postId}`).catch(() => {})
    }
  })

  test('reply notifies parent comment author only, not the post author', async ({ browser }) => {
    const userA = await createUser('a')
    const userB = await createUser('b')
    const userC = await createUser('c')
    const postTitle = `Notif reply ${suffix()}`
    let postId: number | null = null
    const ctxA = await openContextAsToken(browser, userA.api.token)

    try {
      const post = await userC.api.post<CreatedPost>('/posts', {
        title: postTitle,
        content: 'Post owned by C.',
        category: 'Question',
      })
      postId = post.id

      const commentByA = await userA.api.post<{ id: number }>('/comments', {
        postId: post.id,
        content: 'Comment from A on C post.',
      })

      await userB.api.post('/comments', {
        postId: post.id,
        parentId: commentByA.id,
        content: 'Reply from B to A.',
      })

      const pageA = await ctxA.newPage()
      await pageA.goto('/')
      const bellA = pageA.getByRole('button', { name: 'Notifications, 1 unread' })
      await expect(bellA).toBeVisible({ timeout: 10_000 })
      await bellA.click()
      await expect(
        pageA.getByRole('dialog', { name: 'Notifications' }),
      ).toContainText(`${userB.displayName} replied to your comment on “${postTitle}”`)

      // C should only have the 1 COMMENT_ON_POST notification from A (no extra reply notification).
      const listC = await userC.api.get<NotificationListResponse>('/notifications?page=1&pageSize=10')
      const forPost = listC.items.filter((n) => n.post?.id === post.id)
      expect(forPost).toHaveLength(1)
      expect(forPost[0]?.type).toBe('COMMENT_ON_POST')
    } finally {
      await ctxA.close()
      if (postId !== null) await userC.api.delete(`/posts/${postId}`).catch(() => {})
    }
  })

  test('commenting on own post creates no notification', async ({ browser }) => {
    const userA = await createUser('a')
    let postId: number | null = null
    const ctxA = await openContextAsToken(browser, userA.api.token)

    try {
      const post = await userA.api.post<CreatedPost>('/posts', {
        title: `Self comment ${suffix()}`,
        content: 'My own post.',
        category: 'Question',
      })
      postId = post.id

      await userA.api.post('/comments', {
        postId: post.id,
        content: 'Adding my own note.',
      })

      const pageA = await ctxA.newPage()
      await pageA.goto('/')
      const bell = pageA.getByRole('button', { name: 'Notifications' })
      await expect(bell).toBeVisible()
      await bell.click()
      await expect(pageA.getByRole('dialog', { name: 'Notifications' })).toContainText(
        "You're all caught up.",
      )
    } finally {
      await ctxA.close()
      if (postId !== null) await userA.api.delete(`/posts/${postId}`).catch(() => {})
    }
  })

  test('Mark all as read clears the badge', async ({ browser }) => {
    const userA = await createUser('a')
    const userB = await createUser('b')
    let postId: number | null = null
    const ctxA = await openContextAsToken(browser, userA.api.token)

    try {
      const post = await userA.api.post<CreatedPost>('/posts', {
        title: `Mark all ${suffix()}`,
        content: 'Testing mark all as read.',
        category: 'Question',
      })
      postId = post.id

      await userB.api.post('/comments', { postId: post.id, content: 'First comment.' })
      await userB.api.post('/comments', { postId: post.id, content: 'Second comment.' })

      const pageA = await ctxA.newPage()
      await pageA.goto('/')
      const bell = pageA.getByRole('button', { name: 'Notifications, 2 unread' })
      await expect(bell).toBeVisible({ timeout: 10_000 })
      await bell.click()

      const dialog = pageA.getByRole('dialog', { name: 'Notifications' })
      const markAllBtn = dialog.getByRole('button', { name: 'Mark all as read' })
      await expect(markAllBtn).toBeEnabled()
      await markAllBtn.click()

      await expect(markAllBtn).toBeDisabled()
      await expect(pageA.getByRole('button', { name: 'Notifications' })).toBeVisible()
    } finally {
      await ctxA.close()
      if (postId !== null) await userA.api.delete(`/posts/${postId}`).catch(() => {})
    }
  })

  test('moderator warns reported post author from UI; author sees no reporter info', async ({
    browser,
    moderatorApi,
  }) => {
    const userA = await createUser('a')
    const userB = await createUser('b')
    const postTitle = `Warn target ${suffix()}`
    const warningMsg = `Please follow community guidelines ${suffix().slice(-5)}.`
    let postId: number | null = null

    const ctxMod = await browser.newContext({ storageState: STATE.moderator })
    const ctxA = await openContextAsToken(browser, userA.api.token)

    try {
      const post = await userA.api.post<CreatedPost>('/posts', {
        title: postTitle,
        content: 'Post to be reported and warned.',
        category: 'Sell',
      })
      postId = post.id

      const report = await userB.api.post<{ id: number }>('/reports', {
        reason: 'Spam',
        postId: post.id,
        commentId: null,
      })

      const pageMod = await ctxMod.newPage()
      await pageMod.goto('/moderation')
      await pageMod.getByRole('cell', { name: postTitle }).click()
      await pageMod.getByRole('button', { name: 'Warn author' }).click()

      const warnDialog = pageMod.getByRole('dialog', { name: 'Warn author' })
      await expect(warnDialog).toBeVisible()
      await warnDialog.getByLabel('Message to the author').fill(warningMsg)
      await warnDialog.getByRole('button', { name: 'Send warning' }).click()

      await expect(warnDialog).toBeHidden()
      await expect(pageMod.getByText('Warning sent.')).toBeVisible()
      await expect(pageMod.getByRole('cell', { name: postTitle })).toHaveCount(0)

      // Confirm on API that report is no longer pending.
      const updatedReport = await moderatorApi.get<{ status: string }>(`/reports/${report.id}`)
      expect(updatedReport.status).toBe('resolved')

      // Author sees WARNING notification with message and nothing naming reporter B.
      const pageA = await ctxA.newPage()
      await pageA.goto('/')
      const bellA = pageA.getByRole('button', { name: 'Notifications, 1 unread' })
      await expect(bellA).toBeVisible({ timeout: 10_000 })
      await bellA.click()

      const dialogA = pageA.getByRole('dialog', { name: 'Notifications' })
      await expect(dialogA).toContainText('Warning')
      await expect(dialogA).toContainText(warningMsg)
      await expect(dialogA).not.toContainText(userB.displayName)
      await expect(dialogA).not.toContainText(userB.username)

      const listA = await userA.api.get<NotificationListResponse>('/notifications?page=1&pageSize=10')
      const warnItem = listA.items.find((n) => n.type === 'WARNING' && n.post?.id === post.id)
      expect(warnItem).toBeDefined()
      expect(warnItem?.actor).toBeNull()
      expect(JSON.stringify(warnItem)).not.toContain(userB.username)
      expect(JSON.stringify(warnItem)).not.toContain(userB.displayName)
    } finally {
      await ctxMod.close()
      await ctxA.close()
      if (postId !== null) await userA.api.delete(`/posts/${postId}`).catch(() => {})
    }
  })

  test('another member gets 404 when trying to read or delete user A notification', async () => {
    const userA = await createUser('a')
    const userB = await createUser('b')
    let postId: number | null = null

    try {
      const post = await userA.api.post<CreatedPost>('/posts', {
        title: `Privacy check ${suffix()}`,
        content: 'Testing notification ownership.',
        category: 'Question',
      })
      postId = post.id

      await userB.api.post('/comments', {
        postId: post.id,
        content: 'Trigger notification for A.',
      })

      const listA = await userA.api.get<NotificationListResponse>('/notifications?page=1&pageSize=10')
      expect(listA.items.length).toBeGreaterThan(0)
      const notifId = listA.items[0]!.id

      // B tries to mark A's notification read -> 404.
      const patchRes = await fetch(`${API_URL}/notifications/${notifId}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${userB.api.token}` },
      })
      expect(patchRes.status).toBe(404)

      // B tries to delete A's notification -> 404.
      const deleteRes = await fetch(`${API_URL}/notifications/${notifId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${userB.api.token}` },
      })
      expect(deleteRes.status).toBe(404)

      // B's own list never contains A's notification.
      const listB = await userB.api.get<NotificationListResponse>('/notifications?page=1&pageSize=10')
      expect(listB.items.some((n) => n.id === notifId)).toBe(false)
    } finally {
      if (postId !== null) await userA.api.delete(`/posts/${postId}`).catch(() => {})
    }
  })
})
