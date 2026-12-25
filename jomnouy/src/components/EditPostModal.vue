<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import AppModal from '@/components/AppModal.vue'
import { BASE_URL } from '@/api/http'
import { usePostsStore } from '@/stores/posts'
import { CATEGORIES } from '@/types'
import type { Category, Post } from '@/types'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp']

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
const selectedFile = ref<File | null>(null)
const previewUrl = ref<string | null>(null)
const fileError = ref('')
const submitted = ref(false)
const saving = ref(false)
const serverError = ref('')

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

onUnmounted(clearSelectedFile)

// Only Help, Rent, and Sell posts can be marked Open or Closed; Question posts never show status.
const supportsStatus = computed(() => category.value !== 'Question')

// Reset fields fresh from the post whenever the modal opens (no drafts saved).
watch(
  () => props.open,
  (isOpen) => {
    if (isOpen && props.post) {
      category.value = props.post.category
      title.value = props.post.title
      content.value = props.post.content
      isClosed.value = Boolean(props.post.isClosed)
      clearSelectedFile()
      submitted.value = false
      saving.value = false
      serverError.value = ''
    } else if (!isOpen) {
      clearSelectedFile()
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

async function handleSave() {
  submitted.value = true
  serverError.value = ''
  if (!isValid.value || !props.post || fileError.value) return

  saving.value = true
  try {
    let updated = await postsStore.updatePost(props.post.id, {
      category: category.value,
      title: title.value.trim(),
      content: content.value.trim(),
      // Changing a closed post to Question automatically reopens it (isClosed: false).
      isClosed: supportsStatus.value ? isClosed.value : false,
    })
    if (selectedFile.value) {
      updated = await postsStore.uploadPostImage(props.post.id, selectedFile.value)
    }
    emit('saved', updated)
    emit('close')
  } catch (e) {
    serverError.value = e instanceof Error ? e.message : 'Could not save changes.'
  } finally {
    saving.value = false
  }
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

      <div class="stack" style="gap: 6px">
        <label :for="`edit-post-image-${post?.id ?? 'none'}`" class="label-title">
          Image (optional)
        </label>
        <input
          :id="`edit-post-image-${post?.id ?? 'none'}`"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          :disabled="saving"
          @change="onFileChange"
        />
        <img
          v-if="previewUrl"
          :src="previewUrl"
          alt="Selected image preview"
          class="upload-preview-img"
        />
        <img
          v-else-if="post?.imageUrl"
          :src="`${BASE_URL}${post.imageUrl}`"
          alt="Current post image"
          class="upload-preview-img"
        />
        <div v-if="selectedFile" class="row" style="justify-content: space-between">
          <span class="muted">{{ selectedFile.name }}</span>
          <button type="button" class="btn btn-sm" :disabled="saving" @click="clearSelectedFile">
            Remove image
          </button>
        </div>
        <p v-if="fileError" class="error" role="alert">{{ fileError }}</p>
      </div>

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
