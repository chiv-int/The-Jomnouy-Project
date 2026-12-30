<script setup lang="ts">
import { computed } from 'vue'
import AppModal from '@/components/AppModal.vue'
import { BASE_URL } from '@/api/http'
import type { PostImage } from '@/types'

const props = defineProps<{
  open: boolean
  images: PostImage[]
  index: number
  label: string
  titleId: string
}>()

const emit = defineEmits<{
  close: []
  changeIndex: [index: number]
}>()

const activeImage = computed(() => props.images[props.index] ?? null)

function showPrev() {
  if (props.index <= 0) return
  emit('changeIndex', props.index - 1)
}

function showNext() {
  if (props.index >= props.images.length - 1) return
  emit('changeIndex', props.index + 1)
}
</script>

<template>
  <AppModal
    :open="open && activeImage !== null"
    :title="`Image ${index + 1} of ${images.length}`"
    :title-id="titleId"
    @close="emit('close')"
  >
    <div v-if="activeImage" class="image-viewer-body">
      <img
        :src="`${BASE_URL}${activeImage.url}`"
        :alt="`Image ${index + 1} of ${images.length} ${label}`"
        class="image-viewer-img"
      />
      <div v-if="images.length > 1" class="image-viewer-controls">
        <button
          type="button"
          class="btn btn-sm"
          :disabled="index <= 0"
          @click="showPrev"
        >
          Previous
        </button>
        <span class="muted">{{ index + 1 }} of {{ images.length }}</span>
        <button
          type="button"
          class="btn btn-sm"
          :disabled="index >= images.length - 1"
          @click="showNext"
        >
          Next
        </button>
      </div>
    </div>
  </AppModal>
</template>
