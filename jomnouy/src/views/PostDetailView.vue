<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import SkeletonCard from '@/components/SkeletonCard.vue'
import StatePanel from '@/components/StatePanel.vue'
import ItemActionsMenu from '@/components/ItemActionsMenu.vue'
import SharePostButton from '@/components/SharePostButton.vue'
import EditPostModal from '@/components/EditPostModal.vue'
import EditCommentModal from '@/components/EditCommentModal.vue'
import ConfirmDeleteModal from '@/components/ConfirmDeleteModal.vue'
import ReportModal from '@/components/ReportModal.vue'
import { BASE_URL } from '@/api/http'
import { useCommentThread } from '@/composables/useCommentThread'
import { usePostsStore } from '@/stores/posts'
import { useSessionStore } from '@/stores/session'
import type { PostComment } from '@/types'

const store = usePostsStore()
const session = useSessionStore()
const { comments } = storeToRefs(store)
const route = useRoute()
const router = useRouter()

// Flat comments turned into a depth-first list for a single v-for.
const threadedComments = useCommentThread(comments)

// Read the route parameter: /posts/3 gives id = 3
const id = computed(() => Number(route.params.id))

const commentBoxRef = ref<HTMLElement | null>(null)
const commentInputRef = ref<HTMLTextAreaElement | null>(null)
const commentText = ref('')
const commentFile = ref<File | null>(null)
const commentPreviewUrl = ref<string | null>(null)
const commentFileError = ref('')
const commentSubmitted = ref(false)
const commentBusy = ref(false)
const commentError = ref('')

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp']

function clearCommentFile() {
  if (commentPreviewUrl.value) {
    URL.revokeObjectURL(commentPreviewUrl.value)
    commentPreviewUrl.value = null
  }
  commentFile.value = null
  commentFileError.value = ''
}

function onCommentFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  clearCommentFile()
  if (!file) return
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    commentFileError.value = 'Only PNG, JPEG, or WebP images are allowed.'
    input.value = ''
    return
  }
  if (file.size > MAX_IMAGE_BYTES) {
    commentFileError.value = 'Image must be 5 MB or smaller.'
    input.value = ''
    return
  }
  commentFile.value = file
  commentPreviewUrl.value = URL.createObjectURL(file)
}

onUnmounted(clearCommentFile)

// Local reply box state: only one reply box can be open at a time.
const replyingToId = ref<number | null>(null)
const replyText = ref('')
const replySubmitted = ref(false)
const replyBusy = ref(false)
const replyError = ref('')

const actionBusy = ref(false)
const actionError = ref('')
const actionNotice = ref('')

// Local modal state (only one dialog can be open at a time; never stored in Pinia).
const isEditingPost = ref(false)
const editingComment = ref<PostComment | null>(null)
const deleteTarget = ref<{ type: 'post' | 'comment'; id: number } | null>(null)
const deleteBusy = ref(false)
const deleteError = ref('')
const reportTarget = ref<{
  type: 'post' | 'comment'
  postId: number | null
  commentId: number | null
} | null>(null)

const isOwner = computed(
  () =>
    store.currentPost !== null &&
    session.currentUser !== null &&
    store.currentPost.userId === session.currentUser.id,
)
const isPinned = computed(() =>
  store.currentPost ? store.isPinned(store.currentPost.id) : false,
)

const formattedDate = computed(() => {
  if (!store.currentPost) return ''
  const date = new Date(store.currentPost.createdAt)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
})

function load() {
  actionError.value = ''
  actionNotice.value = ''
  isEditingPost.value = false
  editingComment.value = null
  deleteTarget.value = null
  reportTarget.value = null
  closeReplyBox()
  void store.loadPost(id.value)
}

watch(
  () => session.currentUser?.id ?? null,
  (userId) => {
    if (userId !== null) {
      void store.loadMyPins(userId)
    } else {
      store.clearMyPins()
    }
  },
  { immediate: true },
)

watch(id, load, { immediate: true })

function scrollToComments() {
  commentBoxRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  commentInputRef.value?.focus({ preventScroll: true })
}

async function toggleClosed() {
  if (!store.currentPost) return
  actionBusy.value = true
  actionError.value = ''
  try {
    await store.updatePost(store.currentPost.id, { isClosed: !store.currentPost.isClosed })
    actionNotice.value = store.currentPost.isClosed
      ? 'Help request marked as Closed.'
      : 'Help request reopened.'
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Could not update post status.'
  } finally {
    actionBusy.value = false
  }
}

async function handlePin() {
  if (!store.currentPost || !session.isLoggedIn) return
  actionBusy.value = true
  actionError.value = ''
  try {
    const nowPinned = await store.togglePin(store.currentPost.id)
    actionNotice.value = nowPinned
      ? 'Post pinned to your board.'
      : 'Post removed from your pins.'
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Could not update pin.'
  } finally {
    actionBusy.value = false
  }
}

function openReplyBox(parentId: number) {
  if (replyingToId.value === parentId) {
    closeReplyBox()
    return
  }
  replyingToId.value = parentId
  replyText.value = ''
  replySubmitted.value = false
  replyError.value = ''
}

function closeReplyBox() {
  replyingToId.value = null
  replyText.value = ''
  replySubmitted.value = false
  replyError.value = ''
}

async function submitReply(parentId: number) {
  replySubmitted.value = true
  replyError.value = ''
  const text = replyText.value.trim()
  if (!text || !store.currentPost) return

  replyBusy.value = true
  try {
    await store.addComment(store.currentPost.id, text, parentId)
    closeReplyBox()
  } catch (e) {
    replyError.value = e instanceof Error ? e.message : 'Could not post reply.'
  } finally {
    replyBusy.value = false
  }
}

function openDelete(type: 'post' | 'comment', targetId: number) {
  deleteError.value = ''
  deleteTarget.value = { type, id: targetId }
}

function openReport(type: 'post' | 'comment', targetId: number) {
  reportTarget.value = {
    type,
    postId: type === 'post' ? targetId : null,
    commentId: type === 'comment' ? targetId : null,
  }
}

async function confirmDelete() {
  if (!deleteTarget.value) return
  const target = deleteTarget.value
  deleteBusy.value = true
  deleteError.value = ''
  try {
    if (target.type === 'post') {
      await store.deletePost(target.id)
      // Close modal first so AppModal's route-leave guard allows returning to the board.
      deleteTarget.value = null
      await router.push({ name: 'home' })
    } else {
      await store.deleteComment(target.id)
      if (replyingToId.value !== null && !comments.value.some((c) => c.id === replyingToId.value)) {
        closeReplyBox()
      }
      deleteTarget.value = null
    }
  } catch (e) {
    deleteError.value = e instanceof Error ? e.message : `Could not delete ${target.type}.`
  } finally {
    deleteBusy.value = false
  }
}

async function submitComment() {
  commentSubmitted.value = true
  commentError.value = ''
  const text = commentText.value.trim()
  if (!text || !store.currentPost || commentFileError.value) return

  commentBusy.value = true
  try {
    const created = await store.addComment(store.currentPost.id, text)
    if (commentFile.value) {
      await store.uploadCommentImage(created.id, commentFile.value)
    }
    commentText.value = ''
    clearCommentFile()
    commentSubmitted.value = false
  } catch (e) {
    commentError.value = e instanceof Error ? e.message : 'Could not post comment.'
  } finally {
    commentBusy.value = false
  }
}
</script>

<template>
  <div class="page narrow stack">
    <div>
      <RouterLink
        :to="{ name: 'home' }"
        class="btn-back-arrow"
        aria-label="Back to feed"
        title="Back to feed"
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
          <line x1="19" y1="12" x2="5" y2="12" />
          <polyline points="12 19 5 12 12 5" />
        </svg>
      </RouterLink>
    </div>

    <SkeletonCard v-if="store.loading" />

    <StatePanel
      v-else-if="store.error"
      title="Could not load this post"
      :message="store.error"
      action-label="Try again"
      @action="load"
    />

    <template v-else-if="store.currentPost">
      <article class="box pad stack detail-card">
        <div class="card-top-row">
          <div class="row">
            <span v-if="isPinned" class="tag pinned-badge">Pinned</span>
            <span class="tag">{{ store.currentPost.category }}</span>
            <span
              v-if="store.currentPost.isClosed && store.currentPost.category !== 'Question'"
              class="tag closed-badge"
            >
              Closed
            </span>
          </div>

          <ItemActionsMenu
            v-if="session.isLoggedIn"
            :menu-id="`post-${store.currentPost.id}`"
            :is-owner="isOwner"
            :is-moderator="session.isModerator"
            show-pin-option
            :is-pinned="isPinned"
            :pin-busy="actionBusy"
            label="Post options"
            @toggle-pin="handlePin"
            @edit="isEditingPost = true"
            @delete="openDelete('post', store.currentPost.id)"
            @report="openReport('post', store.currentPost.id)"
          />
        </div>

        <h1>{{ store.currentPost.title }}</h1>

        <div class="detail-author-row">
          <RouterLink
            :to="{ name: 'profile', params: { id: store.currentPost.userId } }"
            class="detail-author-avatar"
          >
            {{ store.currentPost.author.displayName.charAt(0) }}
          </RouterLink>
          <div>
            <div class="detail-author-name">
              <RouterLink :to="{ name: 'profile', params: { id: store.currentPost.userId } }">
                {{ store.currentPost.author.displayName }}
              </RouterLink>
              <span class="author-handle">@{{ store.currentPost.author.username }}</span>
              <span v-if="isOwner" class="muted"> · You</span>
            </div>
            <div v-if="formattedDate" class="muted detail-date">{{ formattedDate }}</div>
          </div>
        </div>

        <img
          v-if="store.currentPost.imageUrl"
          :src="`${BASE_URL}${store.currentPost.imageUrl}`"
          :alt="store.currentPost.title"
          class="detail-image-real"
        />

        <p class="detail-content">{{ store.currentPost.content }}</p>

        <!-- Reddit-style action bar: Comments pill (scrolls to comment box) + Share pill -->
        <div class="detail-actions post-action-bar">
          <button
            type="button"
            class="action-pill"
            :aria-label="`Jump to comments (${store.comments.length})`"
            @click="scrollToComments"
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
            <span>{{ store.comments.length }}</span>
          </button>

          <SharePostButton :post-id="store.currentPost.id" />

          <button
            v-if="isOwner && store.currentPost.category === 'Help'"
            type="button"
            class="btn btn-sm"
            :disabled="actionBusy"
            @click="toggleClosed"
          >
            {{ store.currentPost.isClosed ? 'Reopen request' : 'Close request' }}
          </button>
        </div>

        <p v-if="actionNotice" class="inline-success-msg" role="status">{{ actionNotice }}</p>
        <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>
      </article>

      <section class="box pad stack comment-section">
        <h2>Comments ({{ store.comments.length }})</h2>

        <form
          v-if="session.isLoggedIn"
          ref="commentBoxRef"
          class="comment-box stack"
          novalidate
          @submit.prevent="submitComment"
        >
          <label for="new-comment-text" class="comment-form-label">Add a comment</label>
          <textarea
            id="new-comment-text"
            ref="commentInputRef"
            v-model="commentText"
            rows="3"
            placeholder="Share a helpful reply…"
          ></textarea>
          <p v-if="commentSubmitted && !commentText.trim()" class="error">
            Comment cannot be empty.
          </p>
          <div v-if="commentPreviewUrl" class="comment-preview-wrap">
            <img
              :src="commentPreviewUrl"
              alt="Selected comment image preview"
              class="comment-image-preview"
            />
            <button
              type="button"
              class="btn btn-sm"
              :disabled="commentBusy"
              @click="clearCommentFile"
            >
              Remove image
            </button>
          </div>
          <p v-if="commentFileError" class="error" role="alert">{{ commentFileError }}</p>
          <p v-if="commentError" class="error" role="alert">{{ commentError }}</p>
          <div class="comment-box-footer">
            <label class="btn-attach-image" title="Attach PNG, JPEG, or WebP (max 5 MB)">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                class="sr-only"
                :disabled="commentBusy"
                @change="onCommentFileChange"
              />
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
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
              <span>Add image</span>
            </label>
            <button type="submit" class="btn btn-primary btn-comment" :disabled="commentBusy">
              {{ commentBusy ? 'Posting…' : 'Post comment' }}
            </button>
          </div>
        </form>

        <div v-else ref="commentBoxRef" class="notice">
          <RouterLink :to="{ name: 'login', query: { redirect: route.fullPath } }">
            Log in
          </RouterLink>
          to add a comment or reply.
        </div>

        <p v-if="threadedComments.length === 0" class="muted">No comments yet.</p>

        <!-- Single v-for rendering the depth-first ordered thread, visual indent capped at 3 levels -->
        <div
          v-for="item in threadedComments"
          :key="item.comment.id"
          class="comment"
          :class="{ 'comment-reply': item.depth > 0 }"
          :style="{ marginLeft: `calc(${Math.min(item.depth, 3)} * var(--reply-indent, 24px))` }"
        >
          <p v-if="item.replyToUsername" class="reply-indicator">
            ↳ replying to @{{ item.replyToUsername }}
          </p>

          <div class="comment-header">
            <div class="comment-author-wrap">
              <RouterLink
                :to="{ name: 'profile', params: { id: item.comment.userId } }"
                class="comment-author"
              >
                {{ item.comment.author.displayName }}
              </RouterLink>
              <span class="author-handle">@{{ item.comment.author.username }}</span>
            </div>

            <ItemActionsMenu
              v-if="session.isLoggedIn"
              :menu-id="`comment-${item.comment.id}`"
              :is-owner="session.currentUser !== null && item.comment.userId === session.currentUser.id"
              :is-moderator="session.isModerator"
              label="Comment options"
              @edit="editingComment = item.comment"
              @delete="openDelete('comment', item.comment.id)"
              @report="openReport('comment', item.comment.id)"
            />
          </div>

          <p class="comment-body">{{ item.comment.content }}</p>
          <img
            v-if="item.comment.imageUrl"
            :src="`${BASE_URL}${item.comment.imageUrl}`"
            :alt="`Image attached by ${item.comment.author.displayName}`"
            class="comment-image"
          />

          <div v-if="session.isLoggedIn" class="comment-footer">
            <button
              type="button"
              class="btn-reply"
              @click="openReplyBox(item.comment.id)"
            >
              {{ replyingToId === item.comment.id ? 'Cancel reply' : 'Reply' }}
            </button>
          </div>

          <!-- Inline reply box (at most one open at a time) -->
          <form
            v-if="replyingToId === item.comment.id"
            class="reply-form-box stack"
            novalidate
            @submit.prevent="submitReply(item.comment.id)"
          >
            <label :for="`reply-input-${item.comment.id}`" class="sr-only">
              Reply to @{{ item.comment.author.username }}
            </label>
            <textarea
              :id="`reply-input-${item.comment.id}`"
              v-model="replyText"
              rows="2"
              :placeholder="`Reply to @${item.comment.author.username}...`"
            ></textarea>
            <p v-if="replySubmitted && !replyText.trim()" class="error">
              Reply content is required.
            </p>
            <p v-if="replyError" class="error" role="alert">{{ replyError }}</p>
            <div class="row end">
              <button
                type="button"
                class="btn btn-sm btn-subtle"
                :disabled="replyBusy"
                @click="closeReplyBox"
              >
                Cancel
              </button>
              <button type="submit" class="btn btn-sm btn-primary" :disabled="replyBusy">
                {{ replyBusy ? 'Posting...' : 'Post reply' }}
              </button>
            </div>
          </form>
        </div>
      </section>

      <!-- Modals owned locally by PostDetailView -->
      <EditPostModal
        :open="isEditingPost"
        :post="store.currentPost"
        @close="isEditingPost = false"
      />

      <EditCommentModal
        :open="editingComment !== null"
        :comment="editingComment"
        @close="editingComment = null"
      />

      <ConfirmDeleteModal
        :open="deleteTarget !== null"
        :title="deleteTarget?.type === 'post' ? 'Delete post' : 'Delete comment'"
        :message="
          deleteTarget?.type === 'post'
            ? 'Are you sure you want to delete this post? You will be returned to the board.'
            : 'Are you sure you want to delete this comment? Any replies to it will also be deleted.'
        "
        :deleting="deleteBusy"
        :error="deleteError"
        @close="deleteTarget = null"
        @confirm="confirmDelete"
      />

      <ReportModal
        :open="reportTarget !== null"
        :target-label="reportTarget?.type ?? 'post'"
        :post-id="reportTarget?.postId ?? null"
        :comment-id="reportTarget?.commentId ?? null"
        @close="reportTarget = null"
      />
    </template>
  </div>
</template>
