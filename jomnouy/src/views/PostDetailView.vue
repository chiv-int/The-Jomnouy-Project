<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import ImageCarousel from '@/components/ImageCarousel.vue'
import ImagePicker from '@/components/ImagePicker.vue'
import ImageViewerModal from '@/components/ImageViewerModal.vue'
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
import { formatFullDate, timeAgo } from '@/utils/timeAgo'
import type { PostComment, PostImage } from '@/types'

const MAX_COMMENT_IMAGES = 3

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
const commentFiles = ref<File[]>([])
const commentSubmitted = ref(false)
const commentBusy = ref(false)
const commentError = ref('')
const commentNotice = ref('')

// Local reply box state: only one reply box can be open at a time.
const replyingToId = ref<number | null>(null)
const replyText = ref('')
const replyFiles = ref<File[]>([])
const replySubmitted = ref(false)
const replyBusy = ref(false)
const replyError = ref('')

const actionBusy = ref(false)
const actionError = ref('')
const actionNotice = ref('')
const uploadWarningDismissed = ref(false)
// Shared image viewer modal state for both post and comment images (null means closed).
const viewerState = ref<{
  images: PostImage[]
  index: number
  label: string
} | null>(null)

const showImageUploadWarning = computed(
  () => !uploadWarningDismissed.value && route.query.imageUploadFailed === '1',
)

const postImages = computed(() => store.currentPost?.images ?? [])

function openImageViewer(images: PostImage[], index: number, label: string) {
  viewerState.value = { images, index, label }
}

function openPostImageViewer(index: number) {
  if (!store.currentPost) return
  openImageViewer(postImages.value, index, `for the post ${store.currentPost.title}`)
}

function closeImageViewer() {
  viewerState.value = null
}

function setViewerIndex(index: number) {
  if (!viewerState.value) return
  viewerState.value = { ...viewerState.value, index }
}

function handlePostEditSaved() {
  uploadWarningDismissed.value = true
}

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

const relativeDate = computed(() =>
  store.currentPost ? timeAgo(store.currentPost.createdAt) : '',
)
const fullDate = computed(() =>
  store.currentPost ? formatFullDate(store.currentPost.createdAt) : '',
)

function load() {
  actionError.value = ''
  actionNotice.value = ''
  commentNotice.value = ''
  uploadWarningDismissed.value = false
  viewerState.value = null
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

// When navigating from a notification link like /posts/3#comment-12, scroll to that comment once loaded.
watch(
  [() => route.hash, () => store.comments.length],
  async ([hash]) => {
    if (!hash || !hash.startsWith('#comment-')) return
    await nextTick()
    const target = document.getElementById(hash.slice(1))
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  },
  { immediate: true },
)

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
  replyFiles.value = []
  replySubmitted.value = false
  replyError.value = ''
}

function closeReplyBox() {
  replyingToId.value = null
  replyText.value = ''
  replyFiles.value = []
  replySubmitted.value = false
  replyError.value = ''
}

async function submitReply(parentId: number) {
  replySubmitted.value = true
  replyError.value = ''
  commentNotice.value = ''
  const text = replyText.value.trim()
  if (!text || !store.currentPost) return

  replyBusy.value = true
  try {
    const created = await store.addComment(store.currentPost.id, text, parentId)
    if (replyFiles.value.length > 0) {
      try {
        await store.uploadCommentImages(created.id, replyFiles.value)
      } catch {
        // Keep the posted reply and inform the user they can attach images with Edit.
        commentNotice.value = 'Your comment was posted, but the images could not be uploaded.'
      }
    }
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
  commentNotice.value = ''
  const text = commentText.value.trim()
  if (!text || !store.currentPost) return

  commentBusy.value = true
  try {
    const created = await store.addComment(store.currentPost.id, text)
    if (commentFiles.value.length > 0) {
      try {
        await store.uploadCommentImages(created.id, commentFiles.value)
      } catch {
        // Keep the posted comment and tell the user they can retry with Edit.
        commentNotice.value = 'Your comment was posted, but the images could not be uploaded.'
      }
    }
    commentText.value = ''
    commentFiles.value = []
    commentSubmitted.value = false
  } catch (e) {
    commentError.value = e instanceof Error ? e.message : 'Could not post comment.'
  } finally {
    commentBusy.value = false
  }
}
</script>

<template>
  <div class="page detail-page stack">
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
          <div class="row post-meta">
            <span class="tag">{{ store.currentPost.category }}</span>
            <span class="muted post-author">
              Posted by
              <RouterLink :to="{ name: 'profile', params: { id: store.currentPost.userId } }">
                {{ store.currentPost.author.displayName }}
              </RouterLink>
              <span class="author-handle">@{{ store.currentPost.author.username }}</span>
              <span v-if="isOwner"> · You</span>
              <template v-if="relativeDate">
                · <span :title="fullDate">{{ relativeDate }}</span>
              </template>
            </span>
            <span v-if="isPinned" class="tag pinned-badge">Pinned</span>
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

        <h1 class="detail-title">{{ store.currentPost.title }}</h1>

        <p v-if="showImageUploadWarning" class="inline-warning-msg" role="alert">
          Your post was published, but the images could not be uploaded. You can add them with Edit.
        </p>

        <ImageCarousel
          v-if="postImages.length > 0"
          :images="postImages"
          :title="store.currentPost.title"
          :height="560"
          @open="openPostImageViewer"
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
          <ImagePicker
            v-model="commentFiles"
            :max="MAX_COMMENT_IMAGES"
            :disabled="commentBusy"
            input-id="new-comment-images"
            label="Images (optional)"
          />
          <p v-if="commentError" class="error" role="alert">{{ commentError }}</p>
          <div class="comment-box-footer">
            <button type="submit" class="btn btn-primary btn-comment" :disabled="commentBusy">
              {{ commentBusy ? 'Posting...' : 'Post comment' }}
            </button>
          </div>
        </form>

        <p v-if="commentNotice" class="inline-warning-msg" role="alert">
          {{ commentNotice }}
        </p>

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
          :id="`comment-${item.comment.id}`"
          :key="item.comment.id"
          class="comment"
          :class="{ 'comment-reply': item.depth > 0 }"
          :style="{ marginLeft: `calc(${Math.min(item.depth, 3)} * var(--reply-indent, 24px))` }"
        >
          <p v-if="item.replyToUsername" class="reply-indicator">
            ↳ replying to @{{ item.replyToUsername }}
          </p>

          <div class="comment-header">
            <div class="comment-author-row">
              <RouterLink
                :to="{ name: 'profile', params: { id: item.comment.userId } }"
                class="comment-avatar"
                aria-hidden="true"
                tabindex="-1"
              >
                {{ item.comment.author.displayName.charAt(0) }}
              </RouterLink>
              <div class="comment-author-wrap">
                <RouterLink
                  :to="{ name: 'profile', params: { id: item.comment.userId } }"
                  class="comment-author"
                >
                  {{ item.comment.author.displayName }}
                </RouterLink>
                <span class="author-handle">@{{ item.comment.author.username }}</span>
              </div>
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
          <div v-if="item.comment.images.length > 0" class="comment-images-row">
            <button
              v-for="(img, imgIdx) in item.comment.images"
              :key="img.id"
              type="button"
              class="comment-image-btn"
              :aria-label="`Open image ${imgIdx + 1} of ${item.comment.images.length} for comment by ${item.comment.author.displayName}`"
              @click="openImageViewer(item.comment.images, imgIdx, `for comment by ${item.comment.author.displayName}`)"
            >
              <img
                :src="`${BASE_URL}${img.url}`"
                :alt="`Image ${imgIdx + 1} of ${item.comment.images.length} for comment by ${item.comment.author.displayName}`"
                class="comment-image-thumb"
                loading="lazy"
                width="120"
                height="90"
              />
            </button>
          </div>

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
            <ImagePicker
              v-model="replyFiles"
              :max="MAX_COMMENT_IMAGES"
              :disabled="replyBusy"
              :input-id="`reply-images-${item.comment.id}`"
              label="Images (optional)"
            />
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
      <ImageViewerModal
        :open="viewerState !== null"
        :images="viewerState?.images ?? []"
        :index="viewerState?.index ?? 0"
        :label="viewerState?.label ?? ''"
        title-id="image-viewer-title"
        @close="closeImageViewer"
        @change-index="setViewerIndex"
      />

      <EditPostModal
        :open="isEditingPost"
        :post="store.currentPost"
        @close="isEditingPost = false"
        @saved="handlePostEditSaved"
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
