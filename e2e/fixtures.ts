import { randomBytes } from 'node:crypto'
import { test as base, expect } from '@playwright/test'
import { ACCOUNTS, API_URL } from './test-env.js'

export interface ApiClient {
  token: string
  get: <T = unknown>(path: string) => Promise<T>
  post: <T = unknown>(path: string, body: unknown) => Promise<T>
  patch: <T = unknown>(path: string, body: unknown) => Promise<T>
  delete: (path: string) => Promise<void>
}

export interface CreatedPost {
  id: number
  userId: number
  title: string
  content: string
  category: 'Question' | 'Help' | 'Rent' | 'Sell'
  isClosed: boolean
}

export interface CreatePostOverrides {
  title?: string
  content?: string
  category?: 'Question' | 'Help' | 'Rent' | 'Sell'
  isClosed?: boolean
}

async function loginAndCreateClient(email: string, password: string): Promise<ApiClient> {
  const loginRes = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!loginRes.ok) {
    throw new Error(`Fixture login failed for ${email}: HTTP ${loginRes.status}`)
  }
  const { accessToken } = (await loginRes.json()) as { accessToken: string }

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
    token: accessToken,
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    patch: (path, body) => request('PATCH', path, body),
    delete: (path) => request('DELETE', path),
  }
}

function uniqueTitle(prefix = 'E2E post'): string {
  return `${prefix} ${Date.now()}-${randomBytes(3).toString('hex')}`
}

type JomnouyFixtures = {
  memberApi: ApiClient
  memberBApi: ApiClient
  moderatorApi: ApiClient
  createPost: (overrides?: CreatePostOverrides) => Promise<CreatedPost>
}

export const test = base.extend<JomnouyFixtures>({
  memberApi: async ({}, use) => {
    const client = await loginAndCreateClient(
      ACCOUNTS.member.email,
      ACCOUNTS.member.password,
    )
    await use(client)
  },
  memberBApi: async ({}, use) => {
    const client = await loginAndCreateClient(
      ACCOUNTS.memberB.email,
      ACCOUNTS.memberB.password,
    )
    await use(client)
  },
  moderatorApi: async ({}, use) => {
    const client = await loginAndCreateClient(
      ACCOUNTS.moderator.email,
      ACCOUNTS.moderator.password,
    )
    await use(client)
  },
  createPost: async ({ memberApi }, use) => {
    const createdIds: number[] = []

    const factory = async (overrides: CreatePostOverrides = {}): Promise<CreatedPost> => {
      const post = await memberApi.post<CreatedPost>('/posts', {
        title: overrides.title ?? uniqueTitle(),
        content: overrides.content ?? 'Created by Playwright API fixture.',
        category: overrides.category ?? 'Question',
        ...(overrides.isClosed !== undefined ? { isClosed: overrides.isClosed } : {}),
      })
      createdIds.push(post.id)
      return post
    }

    try {
      await use(factory)
    } finally {
      // Clean up every created post even when a test fails.
      for (const id of createdIds) {
        try {
          await memberApi.delete(`/posts/${id}`)
        } catch {
          // Ignore 404 if the test itself already deleted the post.
        }
      }
    }
  },
})

export { expect }
