<script setup lang="ts">
import { nextTick, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useOpenMenu } from '@/composables/useOpenMenu'
import { useNotificationsStore } from '@/stores/notifications'
import { usePostsStore } from '@/stores/posts'
import { useSessionStore } from '@/stores/session'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const postsStore = usePostsStore()
const notificationsStore = useNotificationsStore()
const { currentUser } = storeToRefs(session)

// Share the one-menu-at-a-time state with post and comment "..." menus.
const { isOpen, toggle, close } = useOpenMenu('account')

const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const menuStyle = ref<Record<string, string>>({})

function updateMenuPosition() {
  const trigger = triggerRef.value
  if (!trigger) return

  const rect = trigger.getBoundingClientRect()
  const gap = 6
  const top = rect.bottom + gap
  const right = Math.max(8, window.innerWidth - rect.right)

  menuStyle.value = {
    top: `${Math.max(8, top)}px`,
    right: `${right}px`,
  }
}

function onDocumentClick(event: MouseEvent) {
  const target = event.target
  if (!(target instanceof Node)) return
  if (rootRef.value?.contains(target) || menuRef.value?.contains(target)) return
  close()
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    triggerRef.value?.focus()
  }
}

function onScroll() {
  close()
}

function onResize() {
  updateMenuPosition()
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
    updateMenuPosition()
    addListeners()
    await nextTick()
    updateMenuPosition()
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

async function handleLogout() {
  close()
  // Navigate to the board before clearing session so protected-route watchers do not send us to /login.
  if (route.name !== 'home') {
    await router.push({ name: 'home' })
  }
  session.logout()
  postsStore.clearMyPins()
  notificationsStore.reset()
}
</script>

<template>
  <div v-if="currentUser" ref="rootRef" class="account-menu-container">
    <button
      ref="triggerRef"
      type="button"
      class="avatar account-avatar-btn"
      aria-label="Account menu"
      aria-haspopup="menu"
      :aria-expanded="isOpen"
      :title="`${currentUser.displayName} (@${currentUser.username})`"
      @click="toggle"
    >
      {{ currentUser.displayName.charAt(0) }}
    </button>

    <Teleport to="body">
      <div
        v-if="isOpen"
        ref="menuRef"
        class="owner-dropdown-menu account-dropdown-menu"
        :style="menuStyle"
        role="menu"
        aria-label="Account menu"
      >
        <div class="account-menu-header">
          <div class="account-menu-name">{{ currentUser.displayName }}</div>
          <div class="account-menu-handle">@{{ currentUser.username }}</div>
        </div>

        <RouterLink
          to="/profile"
          class="owner-menu-item account-menu-link"
          role="menuitem"
          @click="close"
        >
          My profile
        </RouterLink>

        <RouterLink
          to="/settings"
          class="owner-menu-item account-menu-link"
          role="menuitem"
          @click="close"
        >
          Settings
        </RouterLink>

        <hr class="account-menu-divider" />

        <button
          type="button"
          class="owner-menu-item btn-menu-delete"
          role="menuitem"
          @click="handleLogout"
        >
          Log out
        </button>
      </div>
    </Teleport>
  </div>
</template>
