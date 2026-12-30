import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { useNotificationPolling } from '@/composables/useNotificationPolling'
import { useNotificationsStore } from '@/stores/notifications'
import { useSessionStore } from '@/stores/session'

const mockUnreadCount = vi.fn<() => Promise<{ count: number }>>()

vi.mock('@/api/notifications', () => ({
  notificationsApi: {
    list: vi.fn(),
    unreadCount: () => mockUnreadCount(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    remove: vi.fn(),
  },
}))

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  })
  document.dispatchEvent(new Event('visibilitychange'))
}

function mountPoller(intervalMs = 60_000) {
  const Comp = defineComponent({
    setup() {
      useNotificationPolling({ intervalMs })
      return {}
    },
    template: '<div />',
  })
  return mount(Comp)
}

describe('useNotificationPolling', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    mockUnreadCount.mockReset()
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('does not poll while logged out, starts on login, and stops + resets on logout', async () => {
    mockUnreadCount.mockResolvedValue({ count: 3 })
    const session = useSessionStore()
    const notifications = useNotificationsStore()
    const wrapper = mountPoller(60_000)

    await flushPromises()
    expect(mockUnreadCount).not.toHaveBeenCalled()

    // Log in: fetches immediately.
    session.currentUser = { id: 1, username: 'dara', displayName: 'Dara', role: 'member' }
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(1)
    expect(notifications.unreadCount).toBe(3)

    // After 60s: polls again.
    await vi.advanceTimersByTimeAsync(60_000)
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(2)

    // Log out: resets store and stops polling completely.
    session.logout()
    await flushPromises()
    expect(notifications.unreadCount).toBe(0)
    expect(notifications.items).toEqual([])
    expect(notifications.status).toBe('idle')

    await vi.advanceTimersByTimeAsync(5 * 60_000)
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(2)

    wrapper.unmount()
  })

  it('pauses while tab is hidden and fetches once when visible again', async () => {
    mockUnreadCount.mockResolvedValue({ count: 1 })
    const session = useSessionStore()
    session.currentUser = { id: 1, username: 'dara', displayName: 'Dara', role: 'member' }

    const wrapper = mountPoller(60_000)
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(1)

    setVisibility('hidden')
    await vi.advanceTimersByTimeAsync(180_000)
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(1)

    setVisibility('visible')
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(2)

    wrapper.unmount()
  })

  it('slows down to 5 minutes after 3 consecutive failures without setting error status', async () => {
    mockUnreadCount.mockRejectedValue(new Error('offline'))
    const session = useSessionStore()
    const notifications = useNotificationsStore()
    session.currentUser = { id: 1, username: 'dara', displayName: 'Dara', role: 'member' }

    const wrapper = mountPoller(60_000)
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(1) // failure 1

    await vi.advanceTimersByTimeAsync(60_000)
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(2) // failure 2

    await vi.advanceTimersByTimeAsync(60_000)
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(3) // failure 3 -> backoff to 5 min

    // No error banner triggered by background polls.
    expect(notifications.status).toBe('idle')
    expect(notifications.error).toBeNull()

    // Still quiet after 4 minutes.
    await vi.advanceTimersByTimeAsync(4 * 60_000)
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(3)

    // Fires again at 5 minutes.
    await vi.advanceTimersByTimeAsync(60_000)
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(4)

    wrapper.unmount()
  })

  it('clears timers and listeners on unmount', async () => {
    mockUnreadCount.mockResolvedValue({ count: 2 })
    const session = useSessionStore()
    session.currentUser = { id: 1, username: 'dara', displayName: 'Dara', role: 'member' }

    const wrapper = mountPoller(60_000)
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(1)

    wrapper.unmount()
    setVisibility('visible')
    await vi.advanceTimersByTimeAsync(120_000)
    await flushPromises()
    expect(mockUnreadCount).toHaveBeenCalledTimes(1)
  })
})
