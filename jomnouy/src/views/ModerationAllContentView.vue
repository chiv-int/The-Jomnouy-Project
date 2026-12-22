<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import ModerationNav from '@/components/ModerationNav.vue'
import SkeletonCard from '@/components/SkeletonCard.vue'
import StatePanel from '@/components/StatePanel.vue'
import { useReportsStore } from '@/stores/reports'
import { CATEGORIES } from '@/types'
import type { Category } from '@/types'

const store = useReportsStore()

const search = ref('')
const typeFilter = ref<'All' | 'Post' | 'Comment'>('All')
const categoryFilter = ref<'All' | Category>('All')
const reportsFilter = ref<'Any' | 'Reported' | 'None'>('Any')
const busyKey = ref<string | null>(null)
const feedback = ref('')
const actionError = ref('')

interface ContentRow {
  key: string
  id: number
  type: 'Post' | 'Comment'
  postId: number
  preview: string
  authorId: number
  authorDisplayName: string
  authorUsername: string
  category: Category | 'Comment'
  reportsCount: number
}

function load() {
  feedback.value = ''
  actionError.value = ''
  void store.loadReports({ pageSize: 50 })
}

onMounted(load)

const allRows = computed<ContentRow[]>(() => {
  const postCategoryById = new Map<number, Category>(
    store.allPosts.map((p) => [p.id, p.category]),
  )

  const postRows: ContentRow[] = store.allPosts.map((post) => ({
    key: `post-${post.id}`,
    id: post.id,
    type: 'Post',
    postId: post.id,
    preview: post.title,
    authorId: post.userId,
    authorDisplayName: post.author.displayName,
    authorUsername: post.author.username,
    category: post.category,
    reportsCount: store.reports.filter((r) => r.postId === post.id).length,
  }))

  const commentRows: ContentRow[] = store.allComments.map((comment) => ({
    key: `comment-${comment.id}`,
    id: comment.id,
    type: 'Comment',
    postId: comment.postId,
    preview: comment.content,
    authorId: comment.userId,
    authorDisplayName: comment.author.displayName,
    authorUsername: comment.author.username,
    category: postCategoryById.get(comment.postId) ?? 'Comment',
    reportsCount: store.reports.filter((r) => r.commentId === comment.id).length,
  }))

  return [...postRows, ...commentRows]
})

const filteredRows = computed(() => {
  const q = search.value.trim().toLowerCase()
  return allRows.value.filter((row) => {
    if (typeFilter.value !== 'All' && row.type !== typeFilter.value) return false
    if (categoryFilter.value !== 'All' && row.category !== categoryFilter.value) return false
    if (reportsFilter.value === 'Reported' && row.reportsCount === 0) return false
    if (reportsFilter.value === 'None' && row.reportsCount > 0) return false
    if (
      q &&
      !row.preview.toLowerCase().includes(q) &&
      !row.authorDisplayName.toLowerCase().includes(q) &&
      !row.authorUsername.toLowerCase().includes(q)
    ) {
      return false
    }
    return true
  })
})

async function handleDelete(row: ContentRow) {
  busyKey.value = row.key
  actionError.value = ''
  feedback.value = ''
  try {
    if (row.type === 'Post') {
      await store.deletePost(row.id)
      feedback.value = `Deleted post "${row.preview}".`
    } else {
      await store.deleteComment(row.id)
      feedback.value = 'Deleted comment.'
    }
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Could not delete item.'
  } finally {
    busyKey.value = null
  }
}

async function handleBanAuthor(row: ContentRow) {
  busyKey.value = row.key
  actionError.value = ''
  feedback.value = ''
  try {
    await store.banUser(
      row.authorId,
      `Content moderation on ${row.type.toLowerCase()} #${row.id}`,
    )
    feedback.value = `${row.authorDisplayName} has been banned.`
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Could not ban author.'
  } finally {
    busyKey.value = null
  }
}
</script>

<template>
  <div class="mod-layout">
    <ModerationNav />

    <main class="mod-main stack">
      <div class="mod-page-header">
        <div>
          <h1>All content</h1>
          <p class="muted">Browse and moderate posts and comments across Jomnouy.</p>
        </div>
        <span class="muted">
          {{ store.allPosts.length }} posts · {{ store.allComments.length }} comments
        </span>
      </div>

      <input
        v-model="search"
        type="search"
        class="mod-search-input mod-search-full"
        placeholder="Search content or author"
        aria-label="Search content or author"
      />

      <div class="mod-filter-row">
        <div class="row">
          <select v-model="typeFilter" class="mod-select" aria-label="Filter by type">
            <option value="All">Type: All</option>
            <option value="Post">Type: Post</option>
            <option value="Comment">Type: Comment</option>
          </select>

          <select v-model="categoryFilter" class="mod-select" aria-label="Filter by category">
            <option value="All">Category: All</option>
            <option v-for="cat in CATEGORIES" :key="cat" :value="cat">
              Category: {{ cat }}
            </option>
          </select>

          <select v-model="reportsFilter" class="mod-select" aria-label="Filter by reports">
            <option value="Any">Has reports: Any</option>
            <option value="Reported">Has reports: Yes</option>
            <option value="None">Has reports: None</option>
          </select>
        </div>
        <span class="muted">Newest first</span>
      </div>

      <p v-if="feedback" class="inline-success-msg" role="status">{{ feedback }}</p>
      <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>

      <template v-if="store.loading">
        <SkeletonCard v-for="n in 2" :key="n" />
      </template>

      <StatePanel
        v-else-if="store.error"
        title="Could not load content"
        :message="store.error"
        action-label="Try again"
        @action="load"
      />

      <StatePanel
        v-else-if="filteredRows.length === 0"
        title="No matching content"
        message="Try clearing your search or changing the filters."
      />

      <div v-else class="box table-wrap">
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Content preview</th>
              <th>Author</th>
              <th>Category</th>
              <th>Reports</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filteredRows" :key="row.key">
              <td>{{ row.type }}</td>
              <td class="mod-preview-cell">{{ row.preview }}</td>
              <td>
                {{ row.authorDisplayName }}
                <span class="author-handle">@{{ row.authorUsername }}</span>
              </td>
              <td>{{ row.category }}</td>
              <td>{{ row.reportsCount }}</td>
              <td>
                <div class="row">
                  <RouterLink
                    :to="{ name: 'post-detail', params: { id: row.postId } }"
                    class="btn btn-sm"
                  >
                    View
                  </RouterLink>
                  <button
                    type="button"
                    class="btn btn-sm btn-danger-outline"
                    :disabled="busyKey === row.key"
                    @click="handleDelete(row)"
                  >
                    {{ busyKey === row.key ? 'Deleting…' : 'Delete' }}
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click="handleBanAuthor(row)"
                  >
                    Ban author
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </main>
  </div>
</template>
