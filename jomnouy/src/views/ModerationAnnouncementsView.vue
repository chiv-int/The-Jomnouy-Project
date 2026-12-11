<script setup lang="ts">
import { computed, ref } from 'vue'
import ModerationNav from '@/components/ModerationNav.vue'
import StatePanel from '@/components/StatePanel.vue'
import { useReportsStore } from '@/stores/reports'
import type { Announcement } from '@/types'

const store = useReportsStore()

const editingId = ref<number | undefined>(undefined)
const title = ref(store.activePinnedAnnouncement?.title ?? '')
const message = ref(store.activePinnedAnnouncement?.message ?? '')
const isPinned = ref(true)
const submitted = ref(false)
const feedback = ref('')

const errors = computed(() => ({
  title: title.value.trim().length < 3 ? 'Title must be at least 3 characters.' : '',
  message: message.value.trim() ? '' : 'Message is required.',
}))

const isValid = computed(() => !errors.value.title && !errors.value.message)

function submit() {
  submitted.value = true
  feedback.value = ''
  if (!isValid.value) return

  store.saveAnnouncement({
    id: editingId.value,
    title: title.value.trim(),
    message: message.value.trim(),
    isPinned: isPinned.value,
  })
  feedback.value = editingId.value
    ? 'Announcement updated (shown live on Home feed).'
    : 'Announcement published (shown live on Home feed).'
  editingId.value = undefined
  submitted.value = false
}

function startEdit(item: Announcement) {
  editingId.value = item.id
  title.value = item.title
  message.value = item.message
  isPinned.value = item.isPinned
  submitted.value = false
  feedback.value = ''
}

function resetEditor() {
  editingId.value = undefined
  title.value = ''
  message.value = ''
  isPinned.value = true
  submitted.value = false
}

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
}
</script>

<template>
  <div class="mod-layout">
    <ModerationNav />

    <main class="mod-main stack">
      <div class="mod-page-header">
        <div>
          <h1>Announcements</h1>
          <p class="muted">
            Publish rules and platform updates that appear above the feed. (UI preview)
          </p>
        </div>
        <span class="muted">Moderator access</span>
      </div>

      <p v-if="feedback" class="inline-success-msg" role="status">{{ feedback }}</p>

      <div class="mod-ann-split">
        <form class="box pad stack" novalidate @submit.prevent="submit">
          <div class="row" style="justify-content: space-between">
            <div>
              <h2>Announcement editor</h2>
              <p class="muted">
                {{ editingId ? 'Editing selected announcement' : 'Create or update a community notice' }}
              </p>
            </div>
            <button
              v-if="editingId"
              type="button"
              class="btn btn-sm btn-subtle"
              @click="resetEditor"
            >
              New announcement
            </button>
          </div>

          <label>
            Title
            <input
              v-model="title"
              type="text"
              maxlength="100"
              placeholder="Reminder: keep exchanges safe"
            />
          </label>
          <p v-if="submitted && errors.title" class="error">{{ errors.title }}</p>

          <label>
            Message
            <textarea
              v-model="message"
              rows="4"
              placeholder="Write a short safety reminder or rule update…"
            ></textarea>
          </label>
          <p v-if="submitted && errors.message" class="error">{{ errors.message }}</p>

          <label class="ann-checkbox-row">
            <input v-model="isPinned" type="checkbox" />
            <span>Pin to top</span>
          </label>

          <div class="ann-editor-footer">
            <span class="muted">Visible to everyone</span>
            <button type="submit" class="btn btn-primary">
              {{ editingId ? 'Save changes' : 'Publish' }}
            </button>
          </div>
        </form>

        <aside class="stack">
          <div>
            <h2>Feed preview</h2>
            <p class="muted">How the update appears in the Announcement box.</p>
          </div>

          <div class="box pad dashed announcement-box">
            <div class="announcement-head">
              <svg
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
                <path d="m3 11 18-5v12L3 13v-2z" />
                <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
              </svg>
              <h3>Announcement</h3>
            </div>
            <p class="announcement-title">{{ title.trim() || 'Announcement title' }}</p>
            <p class="muted">
              {{ message.trim() || 'Your announcement message will appear here.' }}
            </p>
            <p class="announcement-meta">
              Moderator · {{ isPinned ? 'Pinned' : 'Unpinned' }}
            </p>
          </div>
        </aside>
      </div>

      <div class="section-header-row">
        <h2>Published announcements</h2>
        <span class="muted">{{ store.announcements.length }} updates · Newest first</span>
      </div>

      <StatePanel
        v-if="store.announcements.length === 0"
        title="No announcements yet"
        message="Publish a community announcement using the editor above."
      />

      <div v-else class="stack">
        <article
          v-for="item in store.announcements"
          :key="item.id"
          class="box pad ann-list-card stack"
        >
          <div class="ann-list-top">
            <h3>{{ item.title }}</h3>
            <span class="tag" :class="{ fill: item.isPinned }">
              {{ item.isPinned ? 'Pinned' : 'Unpinned' }}
            </span>
          </div>

          <p class="muted">{{ item.message }}</p>

          <div class="ann-list-bottom">
            <span class="muted">{{ item.authorName }} · {{ formatDate(item.createdAt) }}</span>
            <div class="row">
              <button type="button" class="btn btn-sm" @click="startEdit(item)">Edit</button>
              <button
                type="button"
                class="btn btn-sm"
                @click="store.togglePinAnnouncement(item.id)"
              >
                {{ item.isPinned ? 'Unpin' : 'Pin' }}
              </button>
              <button
                type="button"
                class="btn btn-sm btn-danger-outline"
                @click="store.deleteAnnouncement(item.id)"
              >
                Delete
              </button>
            </div>
          </div>
        </article>
      </div>
    </main>
  </div>
</template>
