<script setup lang="ts">
import { computed, ref } from 'vue'
import ModerationNav from '@/components/ModerationNav.vue'
import StatePanel from '@/components/StatePanel.vue'
import { useReportsStore } from '@/stores/reports'

const store = useReportsStore()
const search = ref('')
const feedback = ref('')

const filteredBanned = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return store.bannedUsers
  return store.bannedUsers.filter(
    (u) =>
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.reason.toLowerCase().includes(q),
  )
})

function handleUnban(id: number, name: string) {
  store.unbanUser(id)
  feedback.value = `${name} has been unbanned (UI preview).`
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
        <span class="muted">{{ store.bannedUsers.length }} currently banned</span>
      </div>

      <div class="mod-toolbar">
        <input
          v-model="search"
          type="search"
          class="mod-search-input"
          placeholder="Search by name or email"
          aria-label="Search banned users"
        />
        <span class="mod-filter-pill">Status: All reviewed</span>
      </div>

      <div class="mod-info-banner">
        <strong>Community-wide access restrictions</strong>
        <p class="muted">
          Banned users cannot publish posts or comments. Unban restores their ability to
          participate. (UI preview — connects to user ban endpoints in Milestone 3.)
        </p>
      </div>

      <p v-if="feedback" class="inline-success-msg" role="status">{{ feedback }}</p>

      <StatePanel
        v-if="filteredBanned.length === 0"
        title="No banned users found"
        message="There are no banned accounts matching your search."
      />

      <div v-else class="box table-wrap">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Email</th>
              <th>Status</th>
              <th>Ban reason</th>
              <th>Reports</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="user in filteredBanned" :key="user.id">
              <td><strong>{{ user.name }}</strong></td>
              <td class="muted">{{ user.email }}</td>
              <td><span class="tag">Banned</span></td>
              <td>{{ user.reason }}</td>
              <td>{{ user.reportsCount }}</td>
              <td>
                <button
                  type="button"
                  class="btn btn-sm"
                  @click="handleUnban(user.id, user.name)"
                >
                  Unban
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </main>
  </div>
</template>
