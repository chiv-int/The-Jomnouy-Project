import { ref } from 'vue'
import { defineStore } from 'pinia'
import { notificationsApi } from '@/api/notifications'
import type { NotificationItem } from '@/types'

export type NotificationStatus = 'idle' | 'loading' | 'error' | 'success'

// Holds the current user's in-app notifications and unread badge count.
// Every action acts on the logged-in user inferred from the JWT on the API.
export const useNotificationsStore = defineStore('notifications', () => {
  const items = ref<NotificationItem[]>([])
  const unreadCount = ref(0)
  const status = ref<NotificationStatus>('idle')
  const error = ref<string | null>(null)

  // Tracks the newest request id so older out-of-order responses are ignored.
  let latestListRequestId = 0
  let latestCountRequestId = 0

  async function fetch(page = 1, pageSize = 10) {
    const requestId = ++latestListRequestId
    status.value = 'loading'
    error.value = null
    try {
      const result = await notificationsApi.list({ page, pageSize })
      if (requestId === latestListRequestId) {
        items.value = result.items
        unreadCount.value = result.unreadCount
        status.value = 'success'
      }
    } catch (e) {
      if (requestId === latestListRequestId) {
        error.value = e instanceof Error ? e.message : 'Could not load notifications.'
        status.value = 'error'
      }
    }
  }

  // Background-safe: never changes status/error so polling never shows an error banner.
  // Returns true on success (or if superseded by a newer request), false on failure.
  async function fetchUnreadCount(): Promise<boolean> {
    const requestId = ++latestCountRequestId
    try {
      const result = await notificationsApi.unreadCount()
      if (requestId === latestCountRequestId) {
        unreadCount.value = result.count
      }
      return true
    } catch {
      return requestId !== latestCountRequestId
    }
  }

  // Optimistic update: mark read on screen first, roll back if the server request fails.
  async function markRead(id: number): Promise<void> {
    const target = items.value.find((item) => item.id === id)
    if (target && target.readAt !== null) {
      return
    }

    const prevReadAt = target ? target.readAt : null
    const prevUnreadCount = unreadCount.value

    if (target) {
      target.readAt = new Date().toISOString()
      unreadCount.value = Math.max(0, unreadCount.value - 1)
    }

    try {
      const updated = await notificationsApi.markRead(id)
      const idx = items.value.findIndex((item) => item.id === id)
      if (idx !== -1) {
        items.value[idx] = updated
      }
    } catch (e) {
      if (target) {
        const idx = items.value.findIndex((item) => item.id === id)
        const current = idx !== -1 ? items.value[idx] : undefined
        if (current) {
          items.value[idx] = { ...current, readAt: prevReadAt }
        }
        unreadCount.value = prevUnreadCount
      }
      throw e
    }
  }

  async function markAllRead(): Promise<void> {
    if (unreadCount.value === 0) return
    await notificationsApi.markAllRead()
    const nowIso = new Date().toISOString()
    items.value = items.value.map((item) =>
      item.readAt === null ? { ...item, readAt: nowIso } : item,
    )
    unreadCount.value = 0
  }

  async function remove(id: number): Promise<void> {
    const target = items.value.find((item) => item.id === id)
    await notificationsApi.remove(id)
    if (target && target.readAt === null) {
      unreadCount.value = Math.max(0, unreadCount.value - 1)
    }
    items.value = items.value.filter((item) => item.id !== id)
  }

  // Called on logout (and when switching accounts) so stale data is cleared immediately.
  function reset() {
    latestListRequestId++
    latestCountRequestId++
    items.value = []
    unreadCount.value = 0
    status.value = 'idle'
    error.value = null
  }

  return {
    items,
    unreadCount,
    status,
    error,
    fetch,
    fetchUnreadCount,
    markRead,
    markAllRead,
    remove,
    reset,
  }
})
