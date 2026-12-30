<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { BASE_URL } from '@/api/http'
import type { PostImage } from '@/types'

const props = withDefaults(
  defineProps<{
    images: PostImage[]
    title: string
    height?: number
  }>(),
  {
    height: 480,
  },
)

const emit = defineEmits<{
  open: [index: number]
}>()

const trackRef = ref<HTMLElement | null>(null)
const activeIndex = ref(0)
let scrollFrameId: number | null = null

const hasMultiple = computed(() => props.images.length > 1)
const hasPrev = computed(() => hasMultiple.value && activeIndex.value > 0)
const hasNext = computed(() => hasMultiple.value && activeIndex.value < props.images.length - 1)

watch(
  () => props.images.length,
  (length) => {
    if (length === 0) {
      activeIndex.value = 0
    } else if (activeIndex.value >= length) {
      activeIndex.value = length - 1
    }
  },
)

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function goTo(index: number) {
  const maxIndex = props.images.length - 1
  if (maxIndex < 0) return
  const next = Math.max(0, Math.min(index, maxIndex))
  // Update directly so state stays accurate even in test environments that do not scroll.
  activeIndex.value = next

  const track = trackRef.value
  if (track && typeof track.scrollTo === 'function') {
    track.scrollTo({
      left: next * track.clientWidth,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    })
  }
}

function handleScroll() {
  if (scrollFrameId !== null) return
  scrollFrameId = requestAnimationFrame(() => {
    scrollFrameId = null
    const track = trackRef.value
    if (!track || track.clientWidth <= 0) return
    const next = Math.round(track.scrollLeft / track.clientWidth)
    const clamped = Math.max(0, Math.min(next, props.images.length - 1))
    if (clamped !== activeIndex.value) {
      activeIndex.value = clamped
    }
  })
}

function handleKeydown(event: KeyboardEvent) {
  if (!hasMultiple.value) return
  if (event.key === 'ArrowRight') {
    event.preventDefault()
    if (hasNext.value) goTo(activeIndex.value + 1)
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    if (hasPrev.value) goTo(activeIndex.value - 1)
  }
}

onUnmounted(() => {
  if (scrollFrameId !== null) {
    cancelAnimationFrame(scrollFrameId)
    scrollFrameId = null
  }
})
</script>

<template>
  <div
    v-if="images.length > 0"
    class="carousel"
    :style="{ '--carousel-height': `${height}px` }"
    role="region"
    aria-roledescription="carousel"
    :aria-label="`Images for ${title}`"
  >
    <div class="carousel-stage">
      <div
        ref="trackRef"
        class="carousel-track"
        tabindex="0"
        @scroll="handleScroll"
        @keydown="handleKeydown"
      >
        <div
          v-for="(img, index) in images"
          :key="img.id"
          class="carousel-slide"
          role="group"
          aria-roledescription="slide"
          :aria-label="`${index + 1} of ${images.length}`"
        >
          <button
            type="button"
            class="carousel-slide-btn"
            :aria-label="`Open image ${index + 1} of ${images.length} for the post ${title}`"
            @click="emit('open', index)"
          >
            <img
              :src="`${BASE_URL}${img.url}`"
              :alt="`Image ${index + 1} of ${images.length} for the post ${title}`"
              class="carousel-img"
              :height="height"
              :loading="index === 0 ? undefined : 'lazy'"
              :decoding="index === 0 ? undefined : 'async'"
            />
          </button>
        </div>
      </div>

      <span v-if="hasMultiple" class="carousel-counter" aria-hidden="true">
        {{ activeIndex + 1 }} / {{ images.length }}
      </span>

      <button
        v-if="hasPrev"
        type="button"
        class="carousel-arrow carousel-arrow-prev"
        aria-label="Previous image"
        @click.stop="goTo(activeIndex - 1)"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>

      <button
        v-if="hasNext"
        type="button"
        class="carousel-arrow carousel-arrow-next"
        aria-label="Next image"
        @click.stop="goTo(activeIndex + 1)"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>
    </div>

    <div v-if="hasMultiple" class="carousel-dots">
      <button
        v-for="(img, index) in images"
        :key="`dot-${img.id}`"
        type="button"
        class="carousel-dot-btn"
        :aria-label="`Go to image ${index + 1} of ${images.length}`"
        :aria-current="activeIndex === index ? 'true' : undefined"
        @click="goTo(index)"
      >
        <span class="carousel-dot" :class="{ 'is-active': activeIndex === index }"></span>
      </button>
    </div>

    <span v-if="hasMultiple" class="sr-only" aria-live="polite">
      Image {{ activeIndex + 1 }} of {{ images.length }}
    </span>
  </div>
</template>
