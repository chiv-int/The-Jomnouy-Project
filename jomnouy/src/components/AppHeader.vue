<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import AccountMenu from '@/components/AccountMenu.vue'
import NotificationBell from '@/components/NotificationBell.vue'
import { useSessionStore } from '@/stores/session'

defineProps<{
  hideMenuBtn?: boolean
}>()

const emit = defineEmits<{
  toggleMenu: []
}>()

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const { currentUser, isLoggedIn, isModerator } = storeToRefs(session)

// Local state: only the header cares about what is typed in the search box.
const search = ref(typeof route.query.q === 'string' ? route.query.q : '')
let searchTimer: ReturnType<typeof setTimeout> | null = null

function pushSearchQuery(raw: string) {
  const q = raw.trim()
  const nextQuery: Record<string, string> = {}
  if (typeof route.query.category === 'string' && route.query.category) {
    nextQuery.category = route.query.category
  }
  if (q) nextQuery.q = q
  void router.push({ name: 'home', query: nextQuery })
}

watch(
  () => route.query.q,
  (q) => {
    const incoming = typeof q === 'string' ? q : ''
    if (incoming !== search.value.trim()) {
      search.value = incoming
    }
  },
)

// Debounce typing by 300ms so we don't fire an API request on every keystroke.
watch(search, (value) => {
  if (searchTimer !== null) clearTimeout(searchTimer)
  const routeQ = typeof route.query.q === 'string' ? route.query.q : ''
  if (value.trim() === routeQ) return
  if (route.name !== 'home') return
  searchTimer = setTimeout(() => {
    pushSearchQuery(value)
  }, 300)
})

onUnmounted(() => {
  if (searchTimer !== null) clearTimeout(searchTimer)
})

// If the session expires while on a protected route, leave that page.
watch([isLoggedIn, isModerator], ([loggedIn, allowed]) => {
  if (!loggedIn && (route.meta.requiresAuth || route.meta.moderatorOnly)) {
    void router.push({ name: 'login', query: { redirect: route.fullPath } })
  } else if (!allowed && route.meta.moderatorOnly) {
    void router.push({ name: 'home' })
  }
})

function submitSearch() {
  if (searchTimer !== null) clearTimeout(searchTimer)
  pushSearchQuery(search.value)
}
</script>

<template>
  <header class="nav">
    <div class="nav-left">
      <button
        v-if="!hideMenuBtn"
        type="button"
        class="hamburger-btn"
        aria-label="Open navigation menu"
        @click="emit('toggleMenu')"
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      <RouterLink :to="{ name: 'home' }" class="brand">
        <svg
          class="brand-icon"
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="M2 17l10 5 10-5" />
          <path d="M2 12l10 5 10-5" />
        </svg>
        <span class="brand-text">Jomnouy</span>
      </RouterLink>
    </div>

    <div class="nav-center">
      <form class="search" role="search" @submit.prevent="submitSearch">
        <label class="sr-only" for="search">Search posts and people</label>
        <div class="search-wrap">
          <svg
            class="search-icon"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            id="search"
            v-model="search"
            type="search"
            placeholder="Search posts or people"
          />
        </div>
      </form>
    </div>

    <div class="nav-right">
      <template v-if="isLoggedIn && currentUser">
        <RouterLink :to="{ name: 'post-new' }" class="btn btn-primary btn-new-post">
          + New post
        </RouterLink>

        <NotificationBell />

        <AccountMenu />
      </template>

      <template v-else>
        <RouterLink :to="{ name: 'login' }" class="btn btn-sm">Log in</RouterLink>
        <RouterLink :to="{ name: 'signup' }" class="btn btn-primary btn-sm">Sign up</RouterLink>
      </template>
    </div>
  </header>
</template>
