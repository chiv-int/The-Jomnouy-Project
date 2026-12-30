<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useOpenMenu } from '@/composables/useOpenMenu'
import { useNotificationsStore } from '@/stores/notifications'
import { useSessionStore } from '@/stores/session'
import { formatFullDate, timeAgo } from '@/utils/timeAgo'
import type { NotificationItem } from '@/types'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const notificationsStore = useNotificationsStore()
const { items, unreadCount, status, error } = storeToRefs(notificationsStore)

// Share the one-menu-at-a-time composable with post, comment, and account menus.
const { isOpen, toggle, close } = useOpenMenu('notifications')

const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const panelStyle = ref<Record<string, string>>({})
const markAllBusy = ref(false)
const actionError = ref('')

// Track changes to unreadCount for polite screen-reader announcements.
const liveAnnouncement = ref('')
watch(unreadCount, (next, prev) => {
  if (next === prev) return
  if (next === 0) {
    liveAnnouncement.value = 'No unread notifications'
  } else if (next === 1) {
    liveAnnouncement.value = '1 unread notification'
  } else {
    liveAnnouncement.value = `${next} unread notifications`
  }
})

const badgeText = computed(() => {
  if (unreadCount.value <= 0) return ''
  return unreadCount.value > 99 ? '99+' : String(unreadCount.value)
})

const triggerLabel = computed(() =>
  unreadCount.value > 0 ? `Notifications, ${unreadCount.value} unread` : 'Notifications',
)

const visibleItems = computed(() => items.value.slice(0, 10))

function formatNotificationText(item: NotificationItem): string {
  const actorName = item.actor?.displayName ?? 'Someone'
  const postTitle = item.post?.title ?? 'a post'

  if (item.type === 'COMMENT_ON_POST') {
    return `${actorName} commented on your post “${postTitle}”`
  }
  if (item.type === 'REPLY_TO_COMMENT') {
    return `${actorName} replied to your comment on “${postTitle}”`
  }
  return `A moderator sent you a warning: ${item.message ?? ''}`
}

function updatePanelPosition() {
  const trigger = triggerRef.value
  if (!trigger) return

  const rect = trigger.getBoundingClientRect()
  const gap = 6
  const top = rect.bottom + gap
  const right = Math.max(8, window.innerWidth - rect.right)

  panelStyle.value = {
    top: `${Math.max(8, top)}px`,
    right: `${right}px`,
  }
}

function onDocumentClick(event: MouseEvent) {
  const target = event.target
  if (!(target instanceof Node)) return
  if (rootRef.value?.contains(target) || panelRef.value?.contains(target)) return
  close()
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    triggerRef.value?.focus()
  }
}

function onScroll(event: Event) {
  // Scrolling inside the notifications panel itself must not close it.
  if (event.target instanceof Node && panelRef.value?.contains(event.target)) return
  close()
}

function onResize() {
  updatePanelPosition()
}

function addListeners() {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onDocumentKeydown)
  window.addEventListener('scroll', onScroll, true)
  window.addEventListener('resize', onResize)
}

function removeListeners() {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onDocumentKeydown)
  window.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', onResize)
}

watch(isOpen, async (open) => {
  if (open) {
    actionError.value = ''
    updatePanelPosition()
    addListeners()
    void notificationsStore.fetch(1, 10)
    await nextTick()
    updatePanelPosition()
  } else {
    removeListeners()
  }
})

watch(
  () => route.fullPath,
  () => {
    close()
  },
)

onUnmounted(() => {
  removeListeners()
  close()
})

function retryLoad() {
  actionError.value = ''
  void notificationsStore.fetch(1, 10)
}

async function handleMarkAllRead() {
  if (unreadCount.value === 0 || markAllBusy.value) return
  markAllBusy.value = true
  actionError.value = ''
  try {
    await notificationsStore.markAllRead()
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Could not mark notifications as read.'
  } finally {
    markAllBusy.value = false
  }
}

async function handleItemClick(item: NotificationItem) {
  if (item.readAt === null) {
    // Store updates immediately and rolls back automatically if the API call fails.
    void notificationsStore.markRead(item.id).catch(() => {})
  }
  close()

  if (item.post?.id) {
    const hash = item.comment?.id ? `#comment-${item.comment.id}` : ''
    await router.push({
      name: 'post-detail',
      params: { id: item.post.id },
      hash,
    })
  }
}
</script>

<template>
  <div v-if="session.isLoggedIn" ref="rootRef" class="notification-bell-container">
    <button
      ref="triggerRef"
      type="button"
      class="notification-bell-btn"
      :aria-label="triggerLabel"
      aria-haspopup="dialog"
      :aria-expanded="isOpen"
      title="Notifications"
      @click="toggle"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
      <span v-if="unreadCount > 0" class="notification-badge" aria-hidden="true">
        {{ badgeText }}
      </span>
    </button>

    <span class="sr-only" aria-live="polite">{{ liveAnnouncement }}</span>

    <Teleport to="body">
      <div
        v-if="isOpen"
        ref="panelRef"
        class="notifications-panel"
        :style="panelStyle"
        role="dialog"
        aria-label="Notifications"
      >
        <div class="notifications-panel-header">
          <h2 class="notifications-panel-title">Notifications</h2>
          <button
            type="button"
            class="notifications-mark-all-btn"
            :disabled="unreadCount === 0 || markAllBusy"
            @click="handleMarkAllRead"
          >
            Mark all as read
          </button>
        </div>

        <p v-if="actionError" class="notifications-panel-error" role="alert">
          {{ actionError }}
        </p>

        <div
          v-if="status === 'loading'"
          class="notifications-panel-state"
          role="status"
        >
          Loading notifications...
        </div>

        <div v-else-if="status === 'error'" class="notifications-panel-state">
          <p class="notifications-panel-error-text">{{ error ?? 'Could not load notifications.' }}</p>
          <button type="button" class="btn btn-sm" @click="retryLoad">
            Try again
          </button>
        </div>

        <div
          v-else-if="visibleItems.length === 0"
          class="notifications-panel-state muted"
        >
          You're all caught up.
        </div>

        <ul v-else class="notifications-list">
          <li v-for="item in visibleItems" :key="item.id" class="notifications-list-item">
            <button
              type="button"
              class="notification-item-btn"
              :class="{ 'is-unread': item.readAt === null }"
              @click="handleItemClick(item)"
            >
              <span
                class="notification-dot-slot"
                aria-hidden="true"
              >
                <span v-if="item.readAt === null" class="notification-unread-dot"></span>
              </span>

              <span class="notification-item-content">
                <span v-if="item.type === 'WARNING'" class="notification-warning-label">
                  Warning
                </span>
                <span class="notification-item-text">
                  {{ formatNotificationText(item) }}
                </span>
                <span
                  class="notification-item-time"
                  :title="formatFullDate(item.createdAt)"
                >
                  {{ timeAgo(item.createdAt) }}
                </span>
              </span>
            </button>
          </li>
        </ul>
      </div>
    </Teleport>
  </div>
</template>
