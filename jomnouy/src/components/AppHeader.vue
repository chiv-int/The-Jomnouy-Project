<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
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
const { users, currentUser, isModerator } = storeToRefs(session)

// Local state: only the header cares about what is typed in the search box.
const search = ref(typeof route.query.q === 'string' ? route.query.q : '')

watch(
  () => route.query.q,
  (q) => {
    search.value = typeof q === 'string' ? q : ''
  },
)

// If switching to a non-moderator user while on a moderator page, leave that page.
watch(isModerator, (allowed) => {
  if (!allowed && route.meta.moderatorOnly) void router.push({ name: 'home' })
})

function onUserChange(event: Event) {
  const select = event.target as HTMLSelectElement
  session.setCurrentUser(Number(select.value))
}

function submitSearch() {
  const q = search.value.trim()
  void router.push({ name: 'home', query: q ? { q } : {} })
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
      <RouterLink :to="{ name: 'post-new' }" class="btn btn-primary btn-new-post">
        + New post
      </RouterLink>

      <RouterLink
        to="/profile"
        class="avatar"
        aria-label="My profile"
        :title="`My profile: ${currentUser.displayName} (@${currentUser.username})`"
      >
        {{ currentUser.displayName.charAt(0) }}
      </RouterLink>

      <div
        class="demo-user-control"
        title="For testing only. Real login comes later."
      >
        <span class="demo-badge" aria-hidden="true">DEMO</span>
        <label for="demo-user-select" class="demo-user-label">Demo user</label>
        <select
          id="demo-user-select"
          :value="currentUser.id"
          class="demo-user-select"
          aria-label="Demo user"
          title="For testing only. Real login comes later."
          @change="onUserChange"
        >
          <option v-for="user in users" :key="user.id" :value="user.id">
            {{ user.displayName }} (@{{ user.username }})
          </option>
        </select>
      </div>
    </div>
  </header>
</template>
