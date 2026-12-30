<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { BASE_URL } from '@/api/http'
import type { PostImage } from '@/types'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp']

const props = withDefaults(
  defineProps<{
    max: number
    existing?: PostImage[]
    modelValue: File[]
    removedIds?: number[]
    disabled?: boolean
    inputId?: string
    label?: string
  }>(),
  {
    existing: () => [],
    removedIds: undefined,
    disabled: false,
    inputId: 'image-picker-input',
    label: 'Images (optional)',
  },
)

const emit = defineEmits<{
  'update:modelValue': [files: File[]]
  'remove-existing': [imageId: number]
  'undo-remove-existing': [imageId: number]
}>()

const fileInputRef = ref<HTMLInputElement | null>(null)
const rejectionMessages = ref<string[]>([])
// Used when a parent does not pass removedIds (for example, standalone usage or tests).
const internalRemovedIds = ref<number[]>([])
// Keeps one object URL per selected File so previews stay stable and are always revoked.
const previewUrls = ref(new Map<File, string>())

const effectiveRemovedIds = computed<number[]>(() => props.removedIds ?? internalRemovedIds.value)

const existingItems = computed(() =>
  props.existing.map((img, index) => ({
    ...img,
    displayNumber: index + 1,
    isRemoved: effectiveRemovedIds.value.includes(img.id),
  })),
)

const activeExistingCount = computed(
  () => existingItems.value.filter((img) => !img.isRemoved).length,
)

const totalCount = computed(() => activeExistingCount.value + props.modelValue.length)

const newItems = computed(() =>
  props.modelValue.map((file, index) => ({
    file,
    previewUrl: previewUrls.value.get(file) ?? '',
    displayNumber: existingItems.value.length + index + 1,
    index,
  })),
)

const canAddMore = computed(() => !props.disabled && totalCount.value < props.max)

watch(
  () => props.modelValue,
  (files) => {
    const next = new Map<File, string>()
    const currentSet = new Set(files)

    // Revoke URLs for files that are no longer selected.
    for (const [file, url] of previewUrls.value.entries()) {
      if (!currentSet.has(file)) {
        URL.revokeObjectURL(url)
      }
    }

    // Reuse existing URLs and create new ones only for newly added files.
    for (const file of files) {
      const existingUrl = previewUrls.value.get(file)
      next.set(file, existingUrl ?? URL.createObjectURL(file))
    }

    previewUrls.value = next
  },
  { immediate: true },
)

watch(
  () => props.existing,
  (list) => {
    const validIds = new Set(list.map((img) => img.id))
    internalRemovedIds.value = internalRemovedIds.value.filter((id) => validIds.has(id))
  },
)

onUnmounted(() => {
  for (const url of previewUrls.value.values()) {
    URL.revokeObjectURL(url)
  }
  previewUrls.value.clear()
})

function openFileDialog() {
  if (!canAddMore.value) return
  fileInputRef.value?.click()
}

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  rejectionMessages.value = []

  if (files.length === 0) {
    input.value = ''
    return
  }

  const accepted: File[] = []
  const errors: string[] = []

  for (const file of files) {
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      errors.push(`${file.name}: only PNG, JPEG, or WebP images are allowed.`)
      continue
    }
    if (file.size > MAX_IMAGE_BYTES) {
      errors.push(`${file.name}: must be 5 MB or smaller.`)
      continue
    }
    if (activeExistingCount.value + props.modelValue.length + accepted.length >= props.max) {
      errors.push(`${file.name}: maximum of ${props.max} images reached.`)
      continue
    }
    accepted.push(file)
  }

  rejectionMessages.value = errors
  if (accepted.length > 0) {
    emit('update:modelValue', [...props.modelValue, ...accepted])
  }
  // Reset input so selecting the same file again still triggers change.
  input.value = ''
}

function removeNewFile(index: number) {
  rejectionMessages.value = []
  emit(
    'update:modelValue',
    props.modelValue.filter((_, i) => i !== index),
  )
}

function markExistingRemoved(imageId: number) {
  rejectionMessages.value = []
  if (props.removedIds === undefined && !internalRemovedIds.value.includes(imageId)) {
    internalRemovedIds.value = [...internalRemovedIds.value, imageId]
  }
  emit('remove-existing', imageId)
}

function undoExistingRemoved(imageId: number) {
  rejectionMessages.value = []
  if (totalCount.value >= props.max) {
    rejectionMessages.value = [
      `Cannot undo: maximum of ${props.max} images reached. Remove another image first.`,
    ]
    return
  }
  if (props.removedIds === undefined) {
    internalRemovedIds.value = internalRemovedIds.value.filter((id) => id !== imageId)
  }
  emit('undo-remove-existing', imageId)
}
</script>

<template>
  <div class="image-picker">
    <div class="image-picker-header">
      <label :for="inputId" class="label-title">{{ label }}</label>
      <span class="muted image-picker-counter" aria-live="polite">
        {{ totalCount }} of {{ max }} images
      </span>
    </div>

    <div class="image-picker-controls">
      <input
        :id="inputId"
        ref="fileInputRef"
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        class="sr-only"
        :disabled="!canAddMore"
        @change="handleFileChange"
      />
      <button
        type="button"
        class="btn btn-sm"
        :disabled="!canAddMore"
        @click="openFileDialog"
      >
        Add images
      </button>
      <span class="muted image-picker-hint">PNG, JPEG, or WebP · max 5 MB each</span>
    </div>

    <div v-if="existingItems.length > 0 || newItems.length > 0" class="image-picker-grid">
      <div
        v-for="img in existingItems"
        :key="`existing-${img.id}`"
        class="image-picker-item"
        :class="{ 'is-removed': img.isRemoved }"
      >
        <img
          :src="`${BASE_URL}${img.url}`"
          :alt="`Saved image ${img.displayNumber}`"
          class="image-picker-thumb"
          width="120"
          height="90"
        />
        <span v-if="img.isRemoved" class="image-picker-removed-label">Will be removed</span>
        <button
          v-if="img.isRemoved"
          type="button"
          class="btn btn-sm image-picker-action"
          :disabled="disabled"
          :aria-label="`Undo remove image ${img.displayNumber}`"
          @click="undoExistingRemoved(img.id)"
        >
          Undo
        </button>
        <button
          v-else
          type="button"
          class="btn btn-sm image-picker-action"
          :disabled="disabled"
          :aria-label="`Remove image ${img.displayNumber}`"
          @click="markExistingRemoved(img.id)"
        >
          Remove
        </button>
      </div>

      <div
        v-for="item in newItems"
        :key="`new-${item.index}-${item.file.name}`"
        class="image-picker-item"
      >
        <img
          :src="item.previewUrl"
          :alt="`New image ${item.displayNumber}: ${item.file.name}`"
          class="image-picker-thumb"
          width="120"
          height="90"
        />
        <button
          type="button"
          class="btn btn-sm image-picker-action"
          :disabled="disabled"
          :aria-label="`Remove image ${item.displayNumber}`"
          @click="removeNewFile(item.index)"
        >
          Remove
        </button>
      </div>
    </div>

    <div v-if="rejectionMessages.length > 0" class="image-picker-errors" role="alert">
      <p v-for="(message, index) in rejectionMessages" :key="index" class="error">
        {{ message }}
      </p>
    </div>
  </div>
</template>
