<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps<{
  postId: number
}>()

const router = useRouter()

const copied = ref(false)
const announcement = ref('')
const showManualCopy = ref(false)
const hiddenInputRef = ref<HTMLInputElement | null>(null)
const manualInputRef = ref<HTMLInputElement | null>(null)
let resetTimer: ReturnType<typeof setTimeout> | null = null

const shareUrl = computed(() => {
  const path = router.resolve({ name: 'post-detail', params: { id: props.postId } }).href
  return `${window.location.origin}${path}`
})

function markCopied() {
  copied.value = true
  showManualCopy.value = false
  announcement.value = 'Link copied to clipboard.'
  if (resetTimer) clearTimeout(resetTimer)
  resetTimer = setTimeout(() => {
    copied.value = false
    announcement.value = ''
  }, 2000)
}

function tryExecCommandCopy(): boolean {
  const input = hiddenInputRef.value
  if (!input) return false
  input.value = shareUrl.value
  input.focus()
  input.select()
  input.setSelectionRange(0, shareUrl.value.length)
  try {
    return document.execCommand('copy')
  } catch {
    return false
  }
}

async function handleShare() {
  // 1. Try modern Clipboard API first.
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(shareUrl.value)
      markCopied()
      return
    } catch {
      // Fall through to execCommand fallback.
    }
  }

  // 2. Fallback: select a hidden readonly input and copy with execCommand.
  if (tryExecCommandCopy()) {
    markCopied()
    return
  }

  // 3. Final fallback: display a small readonly text box for manual copying.
  showManualCopy.value = true
  announcement.value = 'Copy the post link from the text box.'
  await nextTick()
  manualInputRef.value?.focus()
  manualInputRef.value?.select()
}

onUnmounted(() => {
  if (resetTimer) clearTimeout(resetTimer)
})
</script>

<template>
  <span class="share-control">
    <button
      type="button"
      class="action-pill"
      :class="{ 'is-copied': copied }"
      :aria-label="copied ? 'Link copied' : 'Share post link'"
      @click="handleShare"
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
        <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
        <polyline points="16 6 12 2 8 6" />
        <line x1="12" y1="2" x2="12" y2="15" />
      </svg>
      <span>{{ copied ? 'Link copied' : 'Share' }}</span>
    </button>

    <!-- Hidden readonly input used only for the execCommand fallback -->
    <input
      ref="hiddenInputRef"
      type="text"
      readonly
      tabindex="-1"
      aria-hidden="true"
      class="sr-only"
      :value="shareUrl"
    />

    <!-- Visible manual-copy fallback only if both Clipboard API and execCommand fail -->
    <span v-if="showManualCopy" class="manual-copy-wrap">
      <input
        ref="manualInputRef"
        type="text"
        readonly
        class="manual-copy-input"
        aria-label="Post link"
        :value="shareUrl"
        @focus="($event.target as HTMLInputElement).select()"
      />
      <button
        type="button"
        class="btn btn-sm btn-subtle"
        @click="showManualCopy = false"
      >
        Done
      </button>
    </span>

    <span class="sr-only" aria-live="polite">{{ announcement }}</span>
  </span>
</template>
