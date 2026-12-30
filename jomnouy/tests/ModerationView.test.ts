import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import ModerationView from '@/views/ModerationView.vue'
import { useReportsStore } from '@/stores/reports'
import { useSessionStore } from '@/stores/session'
import type { NotificationItem, Report } from '@/types'

const mockRoute = reactive({
  name: 'moderation',
  fullPath: '/moderation',
  query: {} as Record<string, string>,
  meta: {} as Record<string, boolean>,
})
const mockPush = vi.fn().mockResolvedValue(undefined)

vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
  useRouter: () => ({ push: mockPush }),
  onBeforeRouteLeave: vi.fn(),
  RouterLink: {
    props: ['to'],
    template: '<a><slot /></a>',
  },
}))

const mockReportsApi = {
  list: vi.fn(),
  create: vi.fn(),
  updateStatus: vi.fn(),
  warn: vi.fn<(id: number, message: string) => Promise<{ report: Report; notification: NotificationItem }>>(),
  remove: vi.fn(),
}

vi.mock('@/api/reports', () => ({
  reportsApi: {
    list: (...args: unknown[]) => mockReportsApi.list(...args),
    create: (...args: unknown[]) => mockReportsApi.create(...args),
    updateStatus: (...args: unknown[]) => mockReportsApi.updateStatus(...args),
    warn: (id: number, message: string) => mockReportsApi.warn(id, message),
    remove: (...args: unknown[]) => mockReportsApi.remove(...args),
  },
}))

vi.mock('@/api/posts', () => ({
  postsApi: {
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 50 }),
    remove: vi.fn(),
  },
}))

vi.mock('@/api/comments', () => ({
  commentsApi: {
    listAll: vi.fn().mockResolvedValue([]),
    remove: vi.fn(),
  },
}))

vi.mock('@/api/users', () => ({
  usersApi: {
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 50 }),
    listBanned: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 1 }),
  },
}))

function makeReport(overrides: Partial<Report> = {}): Report {
  return {
    id: 10,
    reporterId: 2,
    reason: 'Spam',
    details: null,
    postId: 100,
    commentId: null,
    status: 'pending',
    createdAt: '2026-12-28T07:00:00.000Z',
    ...overrides,
  }
}

function setupModStore(authorId = 1, reportOverrides: Partial<Report> = {}) {
  const session = useSessionStore()
  session.currentUser = {
    id: 99,
    username: 'moderator',
    displayName: 'Moderator',
    role: 'moderator',
  }

  const report = makeReport(reportOverrides)
  mockReportsApi.list.mockImplementation((opts?: { status?: string; pageSize?: number }) => {
    if (opts?.pageSize === 1) {
      return Promise.resolve({
        items: [],
        total: opts.status === 'pending' ? 1 : 0,
        page: 1,
        pageSize: 1,
      })
    }
    return Promise.resolve({
      items: [report],
      total: 1,
      page: 1,
      pageSize: 10,
    })
  })

  const store = useReportsStore()
  return { store, report, authorId }
}

async function mountModeration(authorId = 1, reportOverrides: Partial<Report> = {}) {
  const { store, report } = setupModStore(authorId, reportOverrides)
  const wrapper = mount(ModerationView, {
    attachTo: document.body,
    global: {
      stubs: {
        ModerationNav: { template: '<nav />' },
        RouterLink: { props: ['to'], template: '<a><slot /></a>' },
      },
    },
  })
  await flushPromises()

  // Populate the target post in the store so target author checks run accurately.
  store.allPosts = [
    {
      id: 100,
      userId: authorId,
      title: 'Reported bike post',
      content: 'Some post content',
      category: 'Sell',
      images: [],
      isClosed: false,
      createdAt: '2026-12-28T06:00:00.000Z',
      author: { id: authorId, username: 'dara', displayName: 'Dara' },
    },
  ]
  await wrapper.vm.$nextTick()
  return { wrapper, store, report }
}

describe('ModerationView — Warn author dialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
    vi.clearAllMocks()
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('hides Warn author when the reported post belongs to the signed-in moderator', async () => {
    const { wrapper } = await mountModeration(99)
    const buttons = wrapper.findAll('button').map((b) => b.text().trim())
    expect(buttons).not.toContain('Warn author')
    wrapper.unmount()
  })

  it('validates message length after first Send attempt and discards text on Cancel', async () => {
    const { wrapper } = await mountModeration(1)
    const warnBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Warn author')
    expect(warnBtn).toBeDefined()
    await warnBtn!.trigger('click')
    await flushPromises()

    // No error before first submit attempt.
    expect(document.body.textContent).not.toContain('between 5 and 300 characters')

    const textarea = document.body.querySelector('#warn-author-message') as HTMLTextAreaElement
    textarea.value = 'hi'
    textarea.dispatchEvent(new Event('input'))
    await flushPromises()

    expect(document.body.textContent).toContain('2 / 300 characters')

    const form = document.body.querySelector('[role="dialog"] form') as HTMLFormElement
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()

    expect(document.body.textContent).toContain(
      'Please write a message between 5 and 300 characters.',
    )
    expect(mockReportsApi.warn).not.toHaveBeenCalled()

    // Cancel discards text when reopened.
    const cancelBtn = Array.from(document.body.querySelectorAll('[role="dialog"] button')).find(
      (b) => b.textContent?.trim() === 'Cancel',
    ) as HTMLButtonElement
    cancelBtn.click()
    await flushPromises()
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()

    await warnBtn!.trigger('click')
    await flushPromises()
    const reopenedTextarea = document.body.querySelector(
      '#warn-author-message',
    ) as HTMLTextAreaElement
    expect(reopenedTextarea.value).toBe('')
    wrapper.unmount()
  })

  it('sends warning, shows Sending... state, resolves report, and shows confirmation', async () => {
    let resolveWarn!: (value: { report: Report; notification: NotificationItem }) => void
    mockReportsApi.warn.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveWarn = resolve
        }),
    )

    const { wrapper, store, report } = await mountModeration(1)
    const warnBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Warn author')
    await warnBtn!.trigger('click')
    await flushPromises()

    const textarea = document.body.querySelector('#warn-author-message') as HTMLTextAreaElement
    textarea.value = 'Please follow board rules.'
    textarea.dispatchEvent(new Event('input'))
    await flushPromises()

    const form = document.body.querySelector('[role="dialog"] form') as HTMLFormElement
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()

    const sendBtn = document.body.querySelector(
      '[role="dialog"] button[type="submit"]',
    ) as HTMLButtonElement
    expect(sendBtn.disabled).toBe(true)
    expect(sendBtn.textContent?.trim()).toBe('Sending...')

    resolveWarn({
      report: { ...report, status: 'resolved' },
      notification: {
        id: 50,
        type: 'WARNING',
        message: 'Please follow board rules.',
        readAt: null,
        createdAt: '2026-12-28T07:30:00.000Z',
        actor: null,
        post: { id: 100, title: 'Reported bike post' },
        comment: null,
      },
    })
    await flushPromises()

    expect(mockReportsApi.warn).toHaveBeenCalledWith(10, 'Please follow board rules.')
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(wrapper.text()).toContain('Warning sent.')
    expect(store.pendingCount).toBe(0)
    expect(store.resolvedCount).toBe(1)
    expect(wrapper.text()).toContain('No pending reports')
    wrapper.unmount()
  })

  it('shows server error inside the dialog when warning fails', async () => {
    mockReportsApi.warn.mockRejectedValueOnce(new Error('Only pending reports can be warned.'))

    const { wrapper } = await mountModeration(1)
    const warnBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Warn author')
    await warnBtn!.trigger('click')
    await flushPromises()

    const textarea = document.body.querySelector('#warn-author-message') as HTMLTextAreaElement
    textarea.value = 'Valid warning message'
    textarea.dispatchEvent(new Event('input'))
    await flushPromises()

    const form = document.body.querySelector('[role="dialog"] form') as HTMLFormElement
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()

    const dialog = document.body.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog?.textContent).toContain('Only pending reports can be warned.')
    wrapper.unmount()
  })
})
