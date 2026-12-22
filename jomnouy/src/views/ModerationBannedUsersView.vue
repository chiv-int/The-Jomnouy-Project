<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ModerationNav from '@/components/ModerationNav.vue'
import PaginationControls from '@/components/PaginationControls.vue'
import SkeletonCard from '@/components/SkeletonCard.vue'
import StatePanel from '@/components/StatePanel.vue'
import { useReportsStore } from '@/stores/reports'

const store = useReportsStore()
const route = useRoute()
const router = useRouter()
const search = ref('')
const feedback = ref('')
const actionError = ref('')
const busyId = ref<number | null>(null)

const currentPage = computed(() => {
  const raw = Number(route.query.page)
  return Number.isInteger(raw) && raw >= 1 ? raw : 1
})

function load() {
  feedback.value = ''
  actionError.value = ''
  void store.loadBannedUsers({ page: currentPage.value, pageSize: 10 })
}

function goToPage(nextPage: number) {
  void router.push({
    name: 'moderation-banned',
    query: nextPage > 1 ? { page: String(nextPage) } : undefined,
  })
}

watch(currentPage, load, { immediate: true })

const filteredBanned = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return store.bannedUsers
  return store.bannedUsers.filter(
    (u) =>
      u.displayName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.banReason ?? '').toLowerCase().includes(q),
  )
})

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

async function handleUnban(id: number, displayName: string) {
  busyId.value = id
  actionError.value = ''
  feedback.value = ''
  try {
    await store.unbanUser(id)
    feedback.value = `${displayName} has been unbanned.`
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Could not unban user.'
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <div class="mod-layout">
    <ModerationNav />

    <main class="mod-main stack">
      <div class="mod-page-header">
        <div>
          <h1>Banned users</h1>
          <p class="muted">Manage community-wide bans and restore access when appropriate.</p>
        </div>
        <span class="muted">{{ store.bannedTotal }} currently banned</span>
      </div>

      <div class="mod-toolbar">
        <input
          v-model="search"
          type="search"
          class="mod-search-input"
          placeholder="Search by name, username, or reason"
          aria-label="Search banned users"
        />
        <span class="mod-filter-pill">Status: Banned</span>
      </div>

      <div class="mod-info-banner">
        <strong>Community-wide access restrictions</strong>
        <p class="muted">
          Banned users cannot log in to Jomnouy. Unban restores their access immediately.
        </p>
      </div>

      <p v-if="feedback" class="inline-success-msg" role="status">{{ feedback }}</p>
      <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>

      <template v-if="store.loading">
        <SkeletonCard v-for="n in 2" :key="n" />
      </template>

      <StatePanel
        v-else-if="store.error"
        title="Could not load banned users"
        :message="store.error"
        action-label="Try again"
        @action="load"
      />

      <StatePanel
        v-else-if="filteredBanned.length === 0"
        title="No banned users found"
        message="There are no banned accounts matching your search."
      />

      <div v-else class="stack">
        <div class="box table-wrap">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Status</th>
                <th>Ban reason</th>
                <th>Banned at</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="user in filteredBanned" :key="user.id">
                <td>
                  <strong>{{ user.displayName }}</strong>
                  <span class="author-handle">@{{ user.username }}</span>
                </td>
                <td><span class="tag">Banned</span></td>
                <td>{{ user.banReason ?? 'Violated community rules' }}</td>
                <td>{{ formatDate(user.bannedAt) }}</td>
                <td>
                  <button
                    type="button"
                    class="btn btn-sm"
                    :disabled="busyId === user.id"
                    @click="handleUnban(user.id, user.displayName)"
                  >
                    {{ busyId === user.id ? 'Unbanning…' : 'Unban' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <PaginationControls
          :page="store.bannedPage"
          :total-pages="store.bannedTotalPages"
          :total="store.bannedTotal"
          item-label="banned users"
          aria-label="Banned users pagination"
          @change="goToPage"
        />
      </div>
    </main>
  </div>
</template>
