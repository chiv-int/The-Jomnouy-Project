<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ImagePicker from '@/components/ImagePicker.vue'
import SkeletonCard from '@/components/SkeletonCard.vue'
import StatePanel from '@/components/StatePanel.vue'
import { usePostsStore } from '@/stores/posts'
import { useSessionStore } from '@/stores/session'
import { CATEGORIES } from '@/types'
import type { Category, PostImage } from '@/types'

const MAX_POST_IMAGES = 5

const route = useRoute()
const router = useRouter()
const store = usePostsStore()
const session = useSessionStore()

const isEditMode = computed(() => route.name === 'post-edit')
const editPostId = computed(() => (isEditMode.value ? Number(route.params.id) : null))

// Local state: what the user is typing only matters while this form is open.
const category = ref<Category | ''>('')
const title = ref('')
const content = ref('')
const newFiles = ref<File[]>([])
const existingImages = ref<PostImage[]>([])
const removedImageIds = ref<number[]>([])
const submitted = ref(false)
const submitting = ref(false)
const submitError = ref('')

function markImageRemoved(imageId: number) {
  if (!removedImageIds.value.includes(imageId)) {
    removedImageIds.value = [...removedImageIds.value, imageId]
  }
}

function undoImageRemoved(imageId: number) {
  removedImageIds.value = removedImageIds.value.filter((id) => id !== imageId)
}

async function loadPostForEdit() {
  submitted.value = false
  submitError.value = ''
  newFiles.value = []
  removedImageIds.value = []

  if (!isEditMode.value || editPostId.value === null) {
    category.value = ''
    title.value = ''
    content.value = ''
    existingImages.value = []
    return
  }

  await store.loadPost(editPostId.value)
  if (store.currentPost) {
    if (session.currentUser && store.currentPost.userId !== session.currentUser.id) {
      submitError.value = 'You can only edit your own posts.'
    }
    category.value = store.currentPost.category
    title.value = store.currentPost.title
    content.value = store.currentPost.content
    existingImages.value = [...store.currentPost.images]
  }
}

watch(
  [isEditMode, editPostId],
  () => {
    void loadPostForEdit()
  },
  { immediate: true },
)

// Client-side validation: one message per field, empty string means "valid".
const errors = computed(() => {
  const t = title.value.trim()
  return {
    category: category.value ? '' : 'Choose a category.',
    title:
      t.length < 3
        ? 'Title must be at least 3 characters.'
        : t.length > 100
          ? 'Title must be 100 characters or fewer.'
          : '',
    content: content.value.trim() ? '' : 'Content is required.',
  }
})

const isValid = computed(
  () => !errors.value.category && !errors.value.title && !errors.value.content,
)

async function submit() {
  submitted.value = true
  submitError.value = ''
  const chosen = category.value
  if (!isValid.value || chosen === '') return

  submitting.value = true
  try {
    if (isEditMode.value && editPostId.value !== null) {
      await store.updatePost(editPostId.value, {
        category: chosen,
        title: title.value.trim(),
        content: content.value.trim(),
      })

      const idsToDelete = [...removedImageIds.value]
      for (const imageId of idsToDelete) {
        await store.deletePostImage(editPostId.value, imageId)
        removedImageIds.value = removedImageIds.value.filter((id) => id !== imageId)
      }

      if (newFiles.value.length > 0) {
        await store.uploadPostImages(editPostId.value, newFiles.value)
      } else if (idsToDelete.length > 0) {
        await store.refreshPost(editPostId.value)
      }

      await router.push({ name: 'post-detail', params: { id: editPostId.value } })
      return
    }

    // Create post first, then upload selected images while keeping the button pending.
    const created = await store.addPost({
      category: chosen,
      title: title.value.trim(),
      content: content.value.trim(),
    })

    if (newFiles.value.length > 0) {
      try {
        await store.uploadPostImages(created.id, newFiles.value)
      } catch {
        // Keep the published post and guide the user to retry from Edit on the post page.
        await router.push({
          name: 'post-detail',
          params: { id: created.id },
          query: { imageUploadFailed: '1' },
        })
        return
      }
    }

    await router.push({ name: 'home' })
  } catch (e) {
    submitError.value =
      e instanceof Error
        ? e.message
        : isEditMode.value
          ? 'Could not save changes.'
          : 'Could not publish the post.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="page narrow stack">
    <div class="create-post-header">
      <div>
        <h1>{{ isEditMode ? 'Edit post' : 'Create / Edit post' }}</h1>
        <p class="muted">Share a question, request or listing with your neighbours.</p>
      </div>
      <span class="muted">{{ isEditMode ? 'Editing' : 'Draft' }}</span>
    </div>

    <SkeletonCard v-if="isEditMode && store.loading" />

    <StatePanel
      v-else-if="isEditMode && store.error"
      title="Could not load post to edit"
      :message="store.error"
      action-label="Try again"
      @action="loadPostForEdit"
    />

    <form v-else class="box pad stack" novalidate @submit.prevent="submit">
      <fieldset class="row">
        <legend>Category</legend>
        <label
          v-for="option in CATEGORIES"
          :key="option"
          class="chip"
          :class="{ 'is-selected': category === option }"
        >
          <input v-model="category" type="radio" name="category" :value="option" />
          {{ option }}
        </label>
      </fieldset>
      <p v-if="submitted && errors.category" class="error">{{ errors.category }}</p>

      <label>
        Title
        <input v-model="title" type="text" maxlength="100" placeholder="Short, clear title" />
        <span class="field-hint">Keep it clear and specific. 3 to 100 characters.</span>
      </label>
      <p v-if="submitted && errors.title" class="error">{{ errors.title }}</p>

      <label>
        Content
        <textarea
          v-model="content"
          rows="6"
          placeholder="Describe the item or your question"
        ></textarea>
      </label>
      <p v-if="submitted && errors.content" class="error">{{ errors.content }}</p>

      <ImagePicker
        v-model="newFiles"
        :max="MAX_POST_IMAGES"
        :existing="existingImages"
        :removed-ids="removedImageIds"
        :disabled="submitting"
        input-id="post-images-input"
        label="Images (optional)"
        @remove-existing="markImageRemoved"
        @undo-remove-existing="undoImageRemoved"
      />

      <p v-if="submitError" class="error" role="alert">{{ submitError }}</p>

      <div class="row end">
        <RouterLink
          :to="isEditMode && editPostId ? { name: 'post-detail', params: { id: editPostId } } : { name: 'home' }"
          class="btn"
        >
          Cancel
        </RouterLink>
        <button class="btn btn-primary" type="submit" :disabled="submitting">
          {{
            submitting
              ? isEditMode
                ? 'Saving...'
                : 'Publishing...'
              : isEditMode
                ? 'Save changes'
                : 'Publish'
          }}
        </button>
      </div>
    </form>
  </div>
</template>
