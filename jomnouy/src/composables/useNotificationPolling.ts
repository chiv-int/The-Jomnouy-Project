import { onUnmounted, watch } from 'vue'
import { useNotificationsStore } from '@/stores/notifications'
import { useSessionStore } from '@/stores/session'

const DEFAULT_POLL_MS = 60_000
const SLOW_POLL_MS = 5 * 60_000
const FAILURE_BACKOFF_THRESHOLD = 3

function parseIntervalMs(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback
  }
  return Math.floor(parsed)
}

export interface NotificationPollingOptions {
  intervalMs?: number
  slowIntervalMs?: number
}

// Polls GET /notifications/unread-count only while a user is logged in and the tab is visible.
// Automatically starts on login / app start, resets on logout / user switch, and cleans up on unmount.
export function useNotificationPolling(options: NotificationPollingOptions = {}) {
  const session = useSessionStore()
  const notifications = useNotificationsStore()

  const intervalMs =
    options.intervalMs ??
    parseIntervalMs(import.meta.env.VITE_NOTIFICATION_POLL_MS, DEFAULT_POLL_MS)
  const slowIntervalMs = options.slowIntervalMs ?? SLOW_POLL_MS

  let timer: ReturnType<typeof setTimeout> | null = null
  let listenerAttached = false
  let activeUserId: number | null = null
  let consecutiveFailures = 0
  let currentRunId = 0

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  function scheduleNext() {
    clearTimer()
    if (activeUserId === null || document.visibilityState !== 'visible') {
      return
    }
    const delay = consecutiveFailures >= FAILURE_BACKOFF_THRESHOLD ? slowIntervalMs : intervalMs
    timer = setTimeout(() => {
      void runPoll()
    }, delay)
  }

  async function runPoll() {
    if (activeUserId === null) return
    clearTimer()
    const runId = currentRunId
    const ok = await notifications.fetchUnreadCount()
    // Ignore completions from a session that already logged out or switched users.
    if (runId !== currentRunId || activeUserId === null) return

    if (ok) {
      consecutiveFailures = 0
    } else {
      consecutiveFailures += 1
    }
    scheduleNext()
  }

  function onVisibilityChange() {
    if (activeUserId === null) return
    if (document.visibilityState === 'visible') {
      void runPoll()
    } else {
      clearTimer()
    }
  }

  function stopPolling(resetStore: boolean) {
    currentRunId++
    activeUserId = null
    consecutiveFailures = 0
    clearTimer()
    if (listenerAttached) {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      listenerAttached = false
    }
    if (resetStore) {
      notifications.reset()
    }
  }

  function startPolling(userId: number) {
    stopPolling(true)
    activeUserId = userId
    if (!listenerAttached) {
      document.addEventListener('visibilitychange', onVisibilityChange)
      listenerAttached = true
    }
    // Fetch immediately on app start, login, or account switch.
    void runPoll()
  }

  watch(
    () => session.currentUser?.id ?? null,
    (userId) => {
      if (userId !== null) {
        startPolling(userId)
      } else {
        stopPolling(true)
      }
    },
    { immediate: true },
  )

  onUnmounted(() => {
    stopPolling(false)
  })
}
