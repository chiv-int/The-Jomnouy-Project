<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppModal from '@/components/AppModal.vue'
import { usePostsStore } from '@/stores/posts'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{
  open: boolean
  targetLabel: 'post' | 'comment'
  postId: number | null
  commentId: number | null
}>()

const emit = defineEmits<{
  close: []
  submitted: [message: string]
}>()

const postsStore = usePostsStore()
const session = useSessionStore()

const reason = ref('')
const submitted = ref(false)
const sending = ref(false)
const serverError = ref('')

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      reason.value = ''
      submitted.value = false
      sending.value = false
      serverError.value = ''
    }
  },
)

const reasonError = computed(() =>
  reason.value.trim() ? '' : 'Please enter a reason for reporting.',
)

async function handleSubmit() {
  submitted.value = true
  serverError.value = ''
  if (reasonError.value) return

  sending.value = true
  try {
    await postsStore.submitReport({
      reporterId: session.currentUser.id,
      reason: reason.value.trim(),
      postId: props.postId,
      commentId: props.commentId,
    })
    emit('submitted', `Thanks — this ${props.targetLabel} has been reported to moderators.`)
    emit('close')
  } catch (e) {
    serverError.value = e instanceof Error ? e.message : 'Could not submit report.'
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <AppModal
    :open="open"
    :title="`Report ${targetLabel}`"
    title-id="report-modal-title"
    :busy="sending"
    @close="emit('close')"
  >
    <form class="stack" novalidate @submit.prevent="handleSubmit">
      <label>
        Reason
        <textarea
          v-model="reason"
          rows="3"
          maxlength="255"
          placeholder="Tell moderators why this content breaks the community rules"
        ></textarea>
      </label>
      <p v-if="submitted && reasonError" class="error">{{ reasonError }}</p>

      <p v-if="serverError" class="error" role="alert">{{ serverError }}</p>

      <div class="row end modal-actions">
        <button type="button" class="btn" :disabled="sending" @click="emit('close')">
          Cancel
        </button>
        <button type="submit" class="btn btn-primary" :disabled="sending">
          {{ sending ? 'Submitting...' : 'Submit report' }}
        </button>
      </div>
    </form>
  </AppModal>
</template>
