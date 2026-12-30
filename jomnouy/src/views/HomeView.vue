<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import PostCard from '@/components/PostCard.vue'
import PaginationControls from '@/components/PaginationControls.vue'
import SkeletonCard from '@/components/SkeletonCard.vue'
import StatePanel from '@/components/StatePanel.vue'
import { usePostsStore } from '@/stores/posts'
import { useReportsStore } from '@/stores/reports'
import { useSessionStore } from '@/stores/session'
import { CATEGORIES } from '@/types'
import type { Category } from '@/types'

const store = usePostsStore()
const reportsStore = useReportsStore()
const session = useSessionStore()
const { activePinnedAnnouncement } = storeToRefs(reportsStore)
const { currentUser } = storeToRefs(session)
const route = useRoute()
const router = useRouter()

// Read category, search query, and page number from the URL so links, reloads, and Back preserve them.
// The board always shows newest first (any ?sort= query param is safely ignored).
const category = computed<Category | 'All'>(() => {
  const cat = route.query.category
  if (typeof cat === 'string' && (CATEGORIES as readonly string[]).includes(cat)) {
    return cat as Category
  }
  return 'All'
})
const query = computed(() => (typeof route.query.q === 'string' ? route.query.q : ''))
const currentPage = computed(() => {
  const raw = Number(route.query.page)
  return Number.isInteger(raw) && raw >= 1 ? raw : 1
})

function buildQuery(nextPage: number): Record<string, string> {
  const nextQuery: Record<string, string> = {}
  if (category.value !== 'All') nextQuery.category = category.value
  if (query.value) nextQuery.q = query.value
  if (nextPage > 1) nextQuery.page = String(nextPage)
  return nextQuery
}

function load() {
  void store.loadPosts({
    category: category.value,
    q: query.value,
    order: 'desc',
    page: currentPage.value,
    pageSize: 10,
  })
  void store.searchPeople(query.value)
}

function goToPage(nextPage: number) {
  void router.push({ name: 'home', query: buildQuery(nextPage) })
}

// Keep pin button states synced with the logged-in user (clear pins when logged out).
watch(
  () => currentUser.value?.id ?? null,
  (userId) => {
    if (userId !== null) {
      void store.loadMyPins(userId)
    } else {
      store.clearMyPins()
    }
  },
  { immediate: true },
)

// Load when the page opens, and again whenever category, search, or page changes.
watch([category, query, currentPage], load, { immediate: true })
</script>

<template>
  <div class="feed-layout">
    <main class="feed-col stack">
      <p v-if="route.query.denied === '1'" class="notice" role="alert">
        You need to be a moderator to open that page.
      </p>

      <div class="feed-filter-bar">
        <div class="feed-heading">
          <h1>{{ category === 'All' ? 'Community board' : category }}</h1>
          <p class="muted">
            <template v-if="query">Search “{{ query }}”</template>
            <template v-else>Ask, help, rent and sell with people nearby.</template>
          </p>
        </div>
      </div>

      <!-- People search results: shown only when searching and at least one user matches -->
      <section
        v-if="query.trim() && store.matchingUsers.length > 0"
        class="box pad people-results"
        aria-label="Matching people"
      >
        <h2 class="people-heading">People</h2>
        <ul class="people-list">
          <li v-for="person in store.matchingUsers" :key="person.id">
            <RouterLink
              :to="{ name: 'profile', params: { id: person.id } }"
              class="people-item"
            >
              <span class="people-avatar">{{ person.displayName.charAt(0) }}</span>
              <span class="people-names">
                <span class="people-display">{{ person.displayName }}</span>
                <span class="author-handle">@{{ person.username }}</span>
              </span>
            </RouterLink>
          </li>
        </ul>
      </section>

      <!-- Loading state -->
      <template v-if="store.loading">
        <div class="post-feed">
          <SkeletonCard v-for="n in 3" :key="n" />
        </div>
      </template>

      <!-- Error state -->
      <StatePanel
        v-else-if="store.error"
        title="Something went wrong"
        :message="store.error"
        action-label="Try again"
        @action="load"
      />

      <!-- Empty state -->
      <StatePanel
        v-else-if="store.orderedPosts.length === 0"
        title="No posts found"
        message="Try another category or a different search."
      />

      <!-- Normal state: current user's pinned posts first (most recently pinned first), then normal order -->
      <template v-else>
        <div class="post-feed">
          <PostCard
            v-for="post in store.orderedPosts"
            :key="post.id"
            :post="post"
            show-pinned-badge
          />
        </div>

        <PaginationControls
          :page="store.page"
          :total-pages="store.totalPages"
          :total="store.total"
          item-label="posts"
          aria-label="Posts pagination"
          @change="goToPage"
        />
      </template>
    </main>

    <aside class="right-col stack" aria-label="Board sidebar">
      <div v-if="activePinnedAnnouncement" class="widget">
        <div class="widget-header">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m3 11 18-5v12L3 13v-2z" />
            <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
          </svg>
          <h2>Announcement</h2>
        </div>
        <div class="widget-body">
          <p class="announcement-title">{{ activePinnedAnnouncement.title }}</p>
          <p class="muted">{{ activePinnedAnnouncement.message }}</p>
          <p class="announcement-meta">
            {{ activePinnedAnnouncement.authorName }} ·
            {{ activePinnedAnnouncement.isPinned ? 'Pinned' : 'Latest' }}
          </p>
        </div>
      </div>

      <div class="widget">
        <div class="widget-header">
          <h2>Community rules</h2>
        </div>
        <div class="widget-body">
          <ol class="rules-list">
            <li>Be kind and respectful.</li>
            <li>Keep posts relevant and local.</li>
            <li>No spam or misleading listings.</li>
            <li>Use the right category.</li>
            <li>Report unsafe or harmful content.</li>
          </ol>
          <p class="rules-footnote">
            Meet in public for exchanges. Never share private payment or identity details.
          </p>
        </div>
      </div>
    </aside>
  </div>
</template>
