<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import ItemActionsMenu from '@/components/ItemActionsMenu.vue'
import ImageCarousel from '@/components/ImageCarousel.vue'
import ImageViewerModal from '@/components/ImageViewerModal.vue'
import SharePostButton from '@/components/SharePostButton.vue'
import EditPostModal from '@/components/EditPostModal.vue'
import ConfirmDeleteModal from '@/components/ConfirmDeleteModal.vue'
import ReportModal from '@/components/ReportModal.vue'
import { usePostsStore } from '@/stores/posts'
import { useSessionStore } from '@/stores/session'
import { formatFullDate, timeAgo } from '@/utils/timeAgo'
import type { Pin, Post } from '@/types'

const props = defineProps<{
  post: Post
  showUnpin?: boolean
  hidePin?: boolean
  showPinnedBadge?: boolean
  menuIdPrefix?: string
}>()

const emit = defineEmits<{
  unpin: [postId: number]
  pinToggled: [post: Post, pin: Pin | null]
  updated: [post: Post]
  deleted: [postId: number]
}>()

const session = useSessionStore()
const postsStore = usePostsStore()

// Local UI state for this card and its dialogs (kept out of stores).
const commentCount = ref<number>(0)
const activeModal = ref<'edit' | 'delete' | 'report' | null>(null)
const viewerIndex = ref<number | null>(null)
const pinBusy = ref(false)
const deleteBusy = ref(false)
const deleteError = ref('')
const actionError = ref('')

const isOwner = computed(
  () => session.currentUser !== null && session.currentUser.id === props.post.userId,
)
const pinned = computed(() => Boolean(props.showUnpin) || postsStore.isPinned(props.post.id))

function openViewer(index: number) {
  viewerIndex.value = index
}

const relativeDate = computed(() => timeAgo(props.post.createdAt))
const fullDate = computed(() => formatFullDate(props.post.createdAt))

onMounted(async () => {
  try {
    commentCount.value = await postsStore.getCommentCount(props.post.id)
  } catch {
    commentCount.value = 0
  }
})

async function handlePinToggle() {
  if (!session.isLoggedIn) return
  if (props.showUnpin) {
    emit('unpin', props.post.id)
    return
  }
  pinBusy.value = true
  actionError.value = ''
  try {
    const createdPin = await postsStore.togglePin(props.post.id)
    emit('pinToggled', props.post, createdPin)
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Could not update pin.'
  } finally {
    pinBusy.value = false
  }
}

function openEdit() {
  activeModal.value = 'edit'
}

function openDelete() {
  deleteError.value = ''
  activeModal.value = 'delete'
}

function openReport() {
  activeModal.value = 'report'
}

function handlePostSaved(updated: Post) {
  emit('updated', updated)
}

async function confirmDelete() {
  deleteBusy.value = true
  deleteError.value = ''
  try {
    await postsStore.deletePost(props.post.id)
    activeModal.value = null
    emit('deleted', props.post.id)
  } catch (e) {
    deleteError.value = e instanceof Error ? e.message : 'Could not delete post.'
  } finally {
    deleteBusy.value = false
  }
}
</script>

<template>
  <article class="feed-post-card">
    <div class="card-body">
      <div class="card-top-row">
        <div class="row post-meta">
          <span class="tag">{{ post.category }}</span>
          <span class="muted post-author">
            Posted by
            <RouterLink :to="{ name: 'profile', params: { id: post.userId } }">
              {{ post.author.displayName }}
            </RouterLink>
            <span class="author-handle">@{{ post.author.username }}</span>
            <template v-if="relativeDate">
              · <span :title="fullDate">{{ relativeDate }}</span>
            </template>
          </span>
          <span v-if="showPinnedBadge && pinned" class="tag pinned-badge">Pinned</span>
          <span v-if="post.isClosed && post.category !== 'Question'" class="tag closed-badge">
            Closed
          </span>
        </div>

        <ItemActionsMenu
          v-if="session.isLoggedIn"
          :menu-id="`${menuIdPrefix ?? (showUnpin ? 'pinned-post' : 'post')}-${post.id}`"
          :is-owner="isOwner"
          :is-moderator="session.isModerator"
          :show-pin-option="!hidePin"
          :is-pinned="pinned"
          :pin-busy="pinBusy"
          :label="`Options for ${post.title}`"
          @toggle-pin="handlePinToggle"
          @edit="openEdit"
          @delete="openDelete"
          @report="openReport"
        />
      </div>

      <h2 class="post-title">
        <RouterLink :to="{ name: 'post-detail', params: { id: post.id } }">
          {{ post.title }}
        </RouterLink>
      </h2>

      <p class="clamp post-preview">{{ post.content }}</p>

      <ImageCarousel
        v-if="post.images.length > 0"
        :images="post.images"
        :title="post.title"
        :height="480"
        @open="openViewer"
      />

      <!-- Reddit-style action bar: Comments pill + Share pill only -->
      <div class="post-action-bar">
        <RouterLink
          :to="{ name: 'post-detail', params: { id: post.id } }"
          class="action-pill"
          :aria-label="`View ${commentCount} ${commentCount === 1 ? 'comment' : 'comments'}`"
        >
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
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <span>{{ commentCount }}</span>
        </RouterLink>

        <SharePostButton :post-id="post.id" />
      </div>

      <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>
    </div>

    <!-- Dialogs owned locally by this PostCard -->
    <ImageViewerModal
      :open="viewerIndex !== null"
      :images="post.images"
      :index="viewerIndex ?? 0"
      :label="`for the post ${post.title}`"
      :title-id="`post-card-viewer-title-${post.id}`"
      @close="viewerIndex = null"
      @change-index="viewerIndex = $event"
    />

    <EditPostModal
      :open="activeModal === 'edit'"
      :post="post"
      @close="activeModal = null"
      @saved="handlePostSaved"
    />

    <ConfirmDeleteModal
      :open="activeModal === 'delete'"
      title="Delete post"
      message="Are you sure you want to delete this post? Its comments will also be removed."
      :deleting="deleteBusy"
      :error="deleteError"
      @close="activeModal = null"
      @confirm="confirmDelete"
    />

    <ReportModal
      :open="activeModal === 'report'"
      target-label="post"
      :post-id="post.id"
      :comment-id="null"
      @close="activeModal = null"
    />
  </article>
</template>
