<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppModal from '@/components/AppModal.vue'
import ImagePicker from '@/components/ImagePicker.vue'
import { usePostsStore } from '@/stores/posts'
import { CATEGORIES } from '@/types'
import type { Category, Post } from '@/types'

const MAX_POST_IMAGES = 5

const props = defineProps<{
  open: boolean
  post: Post | null
}>()

const emit = defineEmits<{
  close: []
  saved: [post: Post]
}>()

const postsStore = usePostsStore()

// Kept local to the modal (not in a store): unsaved edits are temporary and thrown away on Cancel/Escape.
const category = ref<Category>('Question')
const title = ref('')
const content = ref('')
const isClosed = ref(false)
const newFiles = ref<File[]>([])
const removedImageIds = ref<number[]>([])
const submitted = ref(false)
const saving = ref(false)
const serverError = ref('')

// Only Help, Rent, and Sell posts can be marked Open or Closed; Question posts never show status.
const supportsStatus = computed(() => category.value !== 'Question')

function resetLocalState() {
  newFiles.value = []
  removedImageIds.value = []
  submitted.value = false
  saving.value = false
  serverError.value = ''
}

// Reset fields fresh from the post whenever the modal opens (no drafts saved).
watch(
  () => props.open,
  (isOpen) => {
    if (isOpen && props.post) {
      category.value = props.post.category
      title.value = props.post.title
      content.value = props.post.content
      isClosed.value = Boolean(props.post.isClosed)
      resetLocalState()
    } else if (!isOpen) {
      // Clearing newFiles lets ImagePicker revoke preview object URLs immediately.
      resetLocalState()
    }
  },
)

const errors = computed(() => {
  const trimmedTitle = title.value.trim()
  return {
    category: category.value ? '' : 'Choose a category.',
    title:
      trimmedTitle.length < 3
        ? 'Title must be at least 3 characters.'
        : trimmedTitle.length > 100
          ? 'Title must be 100 characters or fewer.'
          : '',
    content: content.value.trim() ? '' : 'Content is required.',
  }
})

const isValid = computed(
  () => !errors.value.category && !errors.value.title && !errors.value.content,
)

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
  if (!isValid.value || !props.post) return

  const postId = props.post.id
  saving.value = true
  let updated: Post
  let deletedAny = false

  // Step 1: PATCH text fields first.
  try {
    updated = await postsStore.updatePost(postId, {
      category: category.value,
      title: title.value.trim(),
      content: content.value.trim(),
      // Changing a closed post to Question automatically reopens it (isClosed: false).
      isClosed: supportsStatus.value ? isClosed.value : false,
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    serverError.value = `Could not save post details: ${message}`
    saving.value = false
    return
  }

  // Step 2: DELETE each saved image marked for removal.
  const idsToDelete = [...removedImageIds.value]
  for (const imageId of idsToDelete) {
    try {
      await postsStore.deletePostImage(postId, imageId)
      deletedAny = true
      removedImageIds.value = removedImageIds.value.filter((id) => id !== imageId)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown error'
      serverError.value = `Post details were saved, but removing an image failed: ${message}`
      saving.value = false
      return
    }
  }

  // Step 3: POST newly added images.
  if (newFiles.value.length > 0) {
    try {
      updated = await postsStore.uploadPostImages(postId, newFiles.value)
    } catch (e) {
      if (deletedAny) {
        try {
          const refreshed = await postsStore.refreshPost(postId)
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
    // Re-fetch so stores hold the exact final server response after image deletions.
    try {
      updated = await postsStore.refreshPost(postId)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown error'
      serverError.value = `Images were removed, but refreshing the post failed: ${message}`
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
    title="Edit post"
    :title-id="`edit-post-title-${post?.id ?? 'none'}`"
    :busy="saving"
    @close="emit('close')"
  >
    <form class="stack" novalidate @submit.prevent="handleSave">
      <fieldset class="row">
        <legend>Category</legend>
        <label
          v-for="option in CATEGORIES"
          :key="option"
          class="chip"
          :class="{ 'is-selected': category === option }"
        >
          <input
            v-model="category"
            type="radio"
            :name="`edit-post-category-${post?.id ?? 'none'}`"
            :value="option"
            :disabled="saving"
          />
          {{ option }}
        </label>
      </fieldset>
      <p v-if="submitted && errors.category" class="error">{{ errors.category }}</p>

      <fieldset v-if="supportsStatus" class="row">
        <legend>Status</legend>
        <label class="chip" :class="{ 'is-selected': !isClosed }">
          <input
            v-model="isClosed"
            type="radio"
            :name="`edit-post-status-${post?.id ?? 'none'}`"
            :value="false"
            :disabled="saving"
          />
          Open
        </label>
        <label class="chip" :class="{ 'is-selected': isClosed }">
          <input
            v-model="isClosed"
            type="radio"
            :name="`edit-post-status-${post?.id ?? 'none'}`"
            :value="true"
            :disabled="saving"
          />
          Closed
        </label>
      </fieldset>

      <label>
        Title
        <input v-model="title" type="text" maxlength="100" placeholder="Short, clear title" />
      </label>
      <p v-if="submitted && errors.title" class="error">{{ errors.title }}</p>

      <label>
        Content
        <textarea v-model="content" rows="5" placeholder="Describe the item or your question"></textarea>
      </label>
      <p v-if="submitted && errors.content" class="error">{{ errors.content }}</p>

      <ImagePicker
        v-model="newFiles"
        :max="MAX_POST_IMAGES"
        :existing="post?.images ?? []"
        :removed-ids="removedImageIds"
        :disabled="saving"
        :input-id="`edit-post-images-${post?.id ?? 'none'}`"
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
