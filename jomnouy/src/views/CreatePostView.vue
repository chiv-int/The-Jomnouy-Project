<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SkeletonCard from '@/components/SkeletonCard.vue'
import StatePanel from '@/components/StatePanel.vue'
import { BASE_URL } from '@/api/http'
import { usePostsStore } from '@/stores/posts'
import { useSessionStore } from '@/stores/session'
import { CATEGORIES } from '@/types'
import type { Category } from '@/types'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp']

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
const selectedFile = ref<File | null>(null)
const previewUrl = ref<string | null>(null)
const fileError = ref('')
const existingImageUrl = ref<string | null>(null)
const submitted = ref(false)
const submitting = ref(false)
const submitError = ref('')

function clearSelectedFile() {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = null
  }
  selectedFile.value = null
  fileError.value = ''
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  clearSelectedFile()
  if (!file) return
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    fileError.value = 'Only PNG, JPEG, or WebP images are allowed.'
    input.value = ''
    return
  }
  if (file.size > MAX_IMAGE_BYTES) {
    fileError.value = 'Image must be 5 MB or smaller.'
    input.value = ''
    return
  }
  selectedFile.value = file
  previewUrl.value = URL.createObjectURL(file)
}

onUnmounted(() => {
  clearSelectedFile()
})

async function loadPostForEdit() {
  submitted.value = false
  submitError.value = ''
  clearSelectedFile()

  if (!isEditMode.value || editPostId.value === null) {
    category.value = ''
    title.value = ''
    content.value = ''
    existingImageUrl.value = null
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
    existingImageUrl.value = store.currentPost.imageUrl ?? null
  }
}

watch([isEditMode, editPostId], () => {
  void loadPostForEdit()
}, { immediate: true })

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
  if (!isValid.value || chosen === '' || fileError.value) return

  submitting.value = true
  try {
    if (isEditMode.value && editPostId.value !== null) {
      await store.updatePost(editPostId.value, {
        category: chosen,
        title: title.value.trim(),
        content: content.value.trim(),
      })
      if (selectedFile.value) {
        await store.uploadPostImage(editPostId.value, selectedFile.value)
      }
      await router.push({ name: 'post-detail', params: { id: editPostId.value } })
    } else {
      const created = await store.addPost({
        category: chosen,
        title: title.value.trim(),
        content: content.value.trim(),
      })
      if (selectedFile.value) {
        await store.uploadPostImage(created.id, selectedFile.value)
      }
      await router.push({ name: 'home' })
    }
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

      <!-- Optional single image upload (PNG, JPEG, or WebP up to 5 MB) -->
      <div class="image-upload-section">
        <label for="post-image-input" class="image-upload-header">
          <span class="label-title">Image (optional)</span>
          <span class="muted">Attach a photo (PNG, JPEG, or WebP, max 5 MB)</span>
        </label>
        <div class="file-dropzone">
          <input
            id="post-image-input"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            class="file-input-native"
            :disabled="submitting"
            @change="onFileChange"
          />
          <div class="file-dropzone-ui">
            <img
              v-if="previewUrl"
              :src="previewUrl"
              alt="Selected image preview"
              class="upload-preview-img"
            />
            <img
              v-else-if="existingImageUrl"
              :src="`${BASE_URL}${existingImageUrl}`"
              alt="Current post image"
              class="upload-preview-img"
            />
            <template v-else>
              <svg
                width="24"
                height="24"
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
              <span class="dropzone-text">Choose an image or drop it here</span>
              <span class="dropzone-sub muted">1 picture · PNG, JPEG or WebP · Up to 5 MB</span>
            </template>
          </div>
        </div>
        <div v-if="selectedFile" class="row" style="justify-content: space-between; margin-top: 6px">
          <span class="muted">{{ selectedFile.name }}</span>
          <button type="button" class="btn btn-sm" @click="clearSelectedFile">Remove image</button>
        </div>
        <p v-if="fileError" class="error" role="alert">{{ fileError }}</p>
      </div>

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
                ? 'Saving…'
                : 'Publishing…'
              : isEditMode
                ? 'Save changes'
                : 'Publish'
          }}
        </button>
      </div>
    </form>
  </div>
</template>
