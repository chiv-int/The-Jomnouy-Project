<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppModal from '@/components/AppModal.vue'
import ImagePicker from '@/components/ImagePicker.vue'
import { usePostsStore } from '@/stores/posts'
import type { PostComment } from '@/types'

const MAX_COMMENT_IMAGES = 3

const props = defineProps<{
  open: boolean
  comment: PostComment | null
}>()

const emit = defineEmits<{
  close: []
  saved: [comment: PostComment]
}>()

const postsStore = usePostsStore()

// Kept local to the modal: unsaved comment text and image choices reset on Cancel/Escape (no drafts).
const content = ref('')
const newFiles = ref<File[]>([])
const removedImageIds = ref<number[]>([])
const submitted = ref(false)
const saving = ref(false)
const serverError = ref('')

function resetLocalState() {
  newFiles.value = []
  removedImageIds.value = []
  submitted.value = false
  saving.value = false
  serverError.value = ''
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen && props.comment) {
      content.value = props.comment.content
      resetLocalState()
    } else if (!isOpen) {
      // Clearing newFiles lets ImagePicker revoke preview object URLs immediately.
      resetLocalState()
    }
  },
)

const contentError = computed(() => (content.value.trim() ? '' : 'Content is required.'))

function markImageRemoved(imageId: number) {
  if (!removedImageIds.value.includes(imageId)) {
    removedImageIds.value = [...removedImageIds.value, imageId]
  }
}

function undoImageRemoved(imageId: number) {
  removedImageIds.value = removedImageIds.value.filter((id) => id !== imageId)
}

async function handleSave() {
  submitted.value = true
  serverError.value = ''
  if (contentError.value || !props.comment) return

  const commentId = props.comment.id
  saving.value = true
  let updated: PostComment
  let deletedAny = false

  // Step 1: PATCH comment content first.
  try {
    updated = await postsStore.updateComment(commentId, content.value.trim())
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    serverError.value = `Could not save comment text: ${message}`
    saving.value = false
    return
  }

  // Step 2: DELETE each saved image marked for removal.
  const idsToDelete = [...removedImageIds.value]
  for (const imageId of idsToDelete) {
    try {
      await postsStore.deleteCommentImage(commentId, imageId)
      deletedAny = true
      removedImageIds.value = removedImageIds.value.filter((id) => id !== imageId)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown error'
      serverError.value = `Comment text was saved, but removing an image failed: ${message}`
      saving.value = false
      return
    }
  }

  // Step 3: POST newly added images.
  if (newFiles.value.length > 0) {
    try {
      updated = await postsStore.uploadCommentImages(commentId, newFiles.value)
    } catch (e) {
      if (deletedAny) {
        try {
          const refreshed = await postsStore.refreshComment(commentId)
          emit('saved', refreshed)
        } catch {
          // Keep current state if refresh also fails.
        }
      }
      const message = e instanceof Error ? e.message : 'Unknown error'
      serverError.value = `Could not upload new images: ${message}`
      saving.value = false
      return
    }
  } else if (deletedAny) {
    try {
      updated = await postsStore.refreshComment(commentId)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown error'
      serverError.value = `Images were removed, but refreshing the comment failed: ${message}`
      saving.value = false
      return
    }
  }

  saving.value = false
  emit('saved', updated)
  emit('close')
}
</script>

<template>
  <AppModal
    :open="open"
    title="Edit comment"
    :title-id="`edit-comment-title-${comment?.id ?? 'none'}`"
    :busy="saving"
    @close="emit('close')"
  >
    <form class="stack" novalidate @submit.prevent="handleSave">
      <label>
        Comment
        <textarea v-model="content" rows="4" placeholder="Update your comment"></textarea>
      </label>
      <p v-if="submitted && contentError" class="error">{{ contentError }}</p>

      <ImagePicker
        v-model="newFiles"
        :max="MAX_COMMENT_IMAGES"
        :existing="comment?.images ?? []"
        :removed-ids="removedImageIds"
        :disabled="saving"
        :input-id="`edit-comment-images-${comment?.id ?? 'none'}`"
        label="Images (optional)"
        @remove-existing="markImageRemoved"
        @undo-remove-existing="undoImageRemoved"
      />

      <p v-if="serverError" class="error" role="alert">{{ serverError }}</p>

      <div class="row end modal-actions">
        <button type="button" class="btn" :disabled="saving" @click="emit('close')">
          Cancel
        </button>
        <button type="submit" class="btn btn-primary" :disabled="saving">
          {{ saving ? 'Saving...' : 'Save changes' }}
        </button>
      </div>
    </form>
  </AppModal>
</template>
