import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import NotificationBell from '@/components/NotificationBell.vue'
import AppHeader from '@/components/AppHeader.vue'
import { useNotificationsStore } from '@/stores/notifications'
import { useSessionStore } from '@/stores/session'
import type { NotificationItem, NotificationsPage } from '@/types'

const mockRoute = reactive({
  name: 'home',
  fullPath: '/',
  query: {} as Record<string, string>,
  meta: {} as Record<string, boolean>,
})
const mockPush = vi.fn().mockResolvedValue(undefined)

vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
  useRouter: () => ({ push: mockPush }),
  RouterLink: {
    props: ['to'],
    template: '<a><slot /></a>',
  },
}))

const mockApi = {
  list: vi.fn<() => Promise<NotificationsPage>>(),
  unreadCount: vi.fn<() => Promise<{ count: number }>>(),
  markRead: vi.fn<(id: number) => Promise<NotificationItem>>(),
  markAllRead: vi.fn<() => Promise<void>>(),
  remove: vi.fn<(id: number) => Promise<void>>(),
}

vi.mock('@/api/notifications', () => ({
  notificationsApi: {
    list: (...args: unknown[]) => mockApi.list(...(args as [])),
    unreadCount: () => mockApi.unreadCount(),
    markRead: (id: number) => mockApi.markRead(id),
    markAllRead: () => mockApi.markAllRead(),
    remove: (id: number) => mockApi.remove(id),
  },
}))

function makeNotification(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: 1,
    type: 'COMMENT_ON_POST',
    message: null,
    readAt: null,
    createdAt: new Date(Date.now() - 2 * 60_000).toISOString(),
    actor: { id: 2, username: 'sophea', displayName: 'Sophea' },
    post: { id: 10, title: 'Bike rental near ITC' },
    comment: { id: 21, content: 'Is it still available?' },
    ...overrides,
  }
}

function loginAsMember() {
  const session = useSessionStore()
  session.currentUser = {
    id: 1,
    username: 'dara',
    displayName: 'Dara',
    role: 'member',
  }
}

describe('NotificationBell', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
    mockRoute.name = 'home'
    mockRoute.fullPath = '/'
    mockRoute.query = {}
    mockRoute.meta = {}
    vi.clearAllMocks()
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('is hidden for guests in both NotificationBell and AppHeader', () => {
    const bellWrapper = mount(NotificationBell, { attachTo: document.body })
    expect(bellWrapper.find('.notification-bell-btn').exists()).toBe(false)
    bellWrapper.unmount()

    const headerWrapper = mount(AppHeader, {
      attachTo: document.body,
      global: {
        stubs: {
          RouterLink: {
            props: ['to'],
            template: '<a><slot /></a>',
          },
        },
      },
    })
    expect(headerWrapper.find('.notification-bell-btn').exists()).toBe(false)
    headerWrapper.unmount()
  })

  it('shows exact unread count badge, hides at 0, and caps at 99+', async () => {
    loginAsMember()
    const store = useNotificationsStore()
    store.unreadCount = 0

    const wrapper = mount(NotificationBell, { attachTo: document.body })
    expect(wrapper.find('.notification-badge').exists()).toBe(false)
    expect(wrapper.find('.notification-bell-btn').attributes('aria-label')).toBe('Notifications')

    store.unreadCount = 4
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.notification-badge').text()).toBe('4')
    expect(wrapper.find('.notification-bell-btn').attributes('aria-label')).toBe(
      'Notifications, 4 unread',
    )

    store.unreadCount = 120
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.notification-badge').text()).toBe('99+')
    expect(wrapper.find('.notification-bell-btn').attributes('aria-label')).toBe(
      'Notifications, 120 unread',
    )
    wrapper.unmount()
  })

  it('opens the panel and renders all three notification item texts safely', async () => {
    loginAsMember()
    const commentItem = makeNotification({
      id: 1,
      type: 'COMMENT_ON_POST',
      actor: { id: 2, username: 'sophea', displayName: 'Sophea' },
      post: { id: 10, title: 'Bike rental' },
      comment: { id: 101, content: 'Nice bike' },
      readAt: null,
    })
    const replyItem = makeNotification({
      id: 2,
      type: 'REPLY_TO_COMMENT',
      actor: { id: 3, username: 'vannak', displayName: 'Vannak' },
      post: { id: 11, title: 'Roommate search' },
      comment: { id: 102, content: 'Count me in' },
      readAt: '2026-12-20T00:00:00.000Z',
    })
    const warningItem = makeNotification({
      id: 3,
      type: 'WARNING',
      actor: null,
      post: { id: 12, title: 'Old post' },
      comment: null,
      message: 'Please keep posts respectful. <b>no html</b>',
      readAt: null,
    })

    mockApi.list.mockResolvedValueOnce({
      items: [commentItem, replyItem, warningItem],
      total: 3,
      page: 1,
      pageSize: 10,
      unreadCount: 2,
    })

    const wrapper = mount(NotificationBell, { attachTo: document.body })
    await wrapper.find('.notification-bell-btn').trigger('click')
    await flushPromises()

    const panel = document.body.querySelector('.notifications-panel')
    expect(panel).not.toBeNull()
    const items = Array.from(document.body.querySelectorAll('.notification-item-btn'))
    expect(items).toHaveLength(3)

    expect(items[0]?.textContent).toContain('Sophea commented on your post “Bike rental”')
    expect(items[0]?.classList.contains('is-unread')).toBe(true)

    expect(items[1]?.textContent).toContain('Vannak replied to your comment on “Roommate search”')
    expect(items[1]?.classList.contains('is-unread')).toBe(false)

    expect(items[2]?.textContent).toContain('Warning')
    expect(items[2]?.textContent).toContain(
      'A moderator sent you a warning: Please keep posts respectful. <b>no html</b>',
    )
    // Plain text only: injected markup must never become a real HTML element.
    expect(items[2]?.querySelector('b')).toBeNull()

    wrapper.unmount()
  })

  it('clicking an item marks it read optimistically, lowers the badge, and navigates', async () => {
    loginAsMember()
    const item = makeNotification({
      id: 7,
      type: 'REPLY_TO_COMMENT',
      post: { id: 42, title: 'Desk lamp' },
      comment: { id: 99, content: 'Still here!' },
      readAt: null,
    })
    mockApi.list.mockResolvedValueOnce({
      items: [item],
      total: 1,
      page: 1,
      pageSize: 10,
      unreadCount: 1,
    })
    mockApi.markRead.mockResolvedValueOnce({
      ...item,
      readAt: '2026-12-28T08:00:00.000Z',
    })

    const wrapper = mount(NotificationBell, { attachTo: document.body })
    await wrapper.find('.notification-bell-btn').trigger('click')
    await flushPromises()

    expect(wrapper.find('.notification-badge').text()).toBe('1')
    const button = document.body.querySelector('.notification-item-btn') as HTMLButtonElement
    button.click()
    await flushPromises()

    expect(mockApi.markRead).toHaveBeenCalledWith(7)
    expect(wrapper.find('.notification-badge').exists()).toBe(false)
    expect(document.body.querySelector('.notifications-panel')).toBeNull()
    expect(mockPush).toHaveBeenCalledWith({
      name: 'post-detail',
      params: { id: 42 },
      hash: '#comment-99',
    })
    wrapper.unmount()
  })

  it('rolls back optimistic markRead if the server request fails', async () => {
    loginAsMember()
    const item = makeNotification({ id: 9, readAt: null })
    const store = useNotificationsStore()
    store.items = [item]
    store.unreadCount = 1
    mockApi.markRead.mockRejectedValueOnce(new Error('Network error'))

    await expect(store.markRead(9)).rejects.toThrow('Network error')
    expect(store.unreadCount).toBe(1)
    expect(store.items[0]?.readAt).toBeNull()
  })

  it('Mark all as read clears the badge and disables itself at 0', async () => {
    loginAsMember()
    mockApi.list.mockResolvedValueOnce({
      items: [makeNotification({ id: 1, readAt: null }), makeNotification({ id: 2, readAt: null })],
      total: 2,
      page: 1,
      pageSize: 10,
      unreadCount: 2,
    })
    mockApi.markAllRead.mockResolvedValueOnce(undefined)

    const wrapper = mount(NotificationBell, { attachTo: document.body })
    await wrapper.find('.notification-bell-btn').trigger('click')
    await flushPromises()

    const markAllBtn = document.body.querySelector(
      '.notifications-mark-all-btn',
    ) as HTMLButtonElement
    expect(markAllBtn.disabled).toBe(false)
    markAllBtn.click()
    await flushPromises()

    expect(mockApi.markAllRead).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.notification-badge').exists()).toBe(false)
    expect(markAllBtn.disabled).toBe(true)
    wrapper.unmount()
  })

  it('shows empty state when there are no notifications', async () => {
    loginAsMember()
    mockApi.list.mockResolvedValueOnce({
      items: [],
      total: 0,
      page: 1,
      pageSize: 10,
      unreadCount: 0,
    })

    const wrapper = mount(NotificationBell, { attachTo: document.body })
    await wrapper.find('.notification-bell-btn').trigger('click')
    await flushPromises()

    expect(document.body.querySelector('.notifications-panel')?.textContent).toContain(
      "You're all caught up.",
    )
    wrapper.unmount()
  })

  it('shows error state and retries when Try again is clicked', async () => {
    loginAsMember()
    mockApi.list
      .mockRejectedValueOnce(new Error('Server down'))
      .mockResolvedValueOnce({
        items: [makeNotification({ id: 5 })],
        total: 1,
        page: 1,
        pageSize: 10,
        unreadCount: 1,
      })

    const wrapper = mount(NotificationBell, { attachTo: document.body })
    await wrapper.find('.notification-bell-btn').trigger('click')
    await flushPromises()

    const panel = document.body.querySelector('.notifications-panel')
    expect(panel?.textContent).toContain('Server down')

    const retryBtn = Array.from(panel?.querySelectorAll('button') ?? []).find(
      (btn) => btn.textContent?.trim() === 'Try again',
    )
    expect(retryBtn).toBeDefined()
    retryBtn?.click()
    await flushPromises()

    expect(mockApi.list).toHaveBeenCalledTimes(2)
    expect(document.body.querySelectorAll('.notification-item-btn')).toHaveLength(1)
    wrapper.unmount()
  })
})
