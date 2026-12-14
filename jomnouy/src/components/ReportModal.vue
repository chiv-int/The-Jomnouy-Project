<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppModal from '@/components/AppModal.vue'
import { usePostsStore } from '@/stores/posts'
import { REPORT_REASON_OPTIONS } from '@/types'
import type { ReportReason } from '@/types'

const props = defineProps<{
  open: boolean
  targetLabel: 'post' | 'comment'
  postId: number | null
  commentId: number | null
}>()

const emit = defineEmits<{
  close: []
}>()

const postsStore = usePostsStore()

const reason = ref<ReportReason | ''>('')
const details = ref('')
const submitted = ref(false)
const sending = ref(false)
const serverError = ref('')
const liveAnnouncement = ref('')
const thanksOpen = ref(false)
const detailsTextareaRef = ref<HTMLTextAreaElement | null>(null)
const okButtonRef = ref<HTMLButtonElement | null>(null)

const instanceKey = computed(
  () => `${props.targetLabel}-${props.postId ?? props.commentId ?? 'item'}`,
)
const radioGroupName = computed(() => `report-reason-${instanceKey.value}`)
const detailsInputId = computed(() => `report-details-${instanceKey.value}`)
const counterId = computed(() => `report-details-counter-${instanceKey.value}`)
const detailsErrorId = computed(() => `report-details-error-${instanceKey.value}`)

const isOtherSelected = computed(() => reason.value === 'Other')
const trimmedDetailsLength = computed(() => details.value.trim().length)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      reason.value = ''
      details.value = ''
      submitted.value = false
      sending.value = false
      serverError.value = ''
      liveAnnouncement.value = ''
    }
  },
)

watch(thanksOpen, async (isOpen) => {
  if (isOpen) {
    // Wait for AppModal to render, then place focus on the OK button inside the popup.
    await nextTick()
    okButtonRef.value?.focus()
  }
})

const reasonError = computed(() => (reason.value ? '' : 'Choose a reason.'))

const detailsError = computed(() => {
  if (!isOtherSelected.value) return ''
  const len = trimmedDetailsLength.value
  return len >= 5 && len <= 300 ? '' : 'Please describe the problem in 5 to 300 characters.'
})

const detailsDescribedBy = computed(() =>
  submitted.value && detailsError.value
    ? `${counterId.value} ${detailsErrorId.value}`
    : counterId.value,
)

// Triggered only on direct user selection (pointer or key), never on modal open/reset.
async function onReasonChange(selected: ReportReason) {
  if (selected === 'Other') {
    liveAnnouncement.value = 'Additional details field opened. Tell us what is wrong.'
    await nextTick()
    detailsTextareaRef.value?.focus()
  } else {
    details.value = ''
    liveAnnouncement.value = ''
  }
}

async function handleSubmit() {
  submitted.value = true
  serverError.value = ''
  const chosen = reason.value
  if (!chosen || detailsError.value) return

  sending.value = true
  try {
    await postsStore.submitReport(
      chosen === 'Other'
        ? {
            reason: chosen,
            details: details.value.trim(),
            postId: props.postId,
            commentId: props.commentId,
          }
        : {
            reason: chosen,
            postId: props.postId,
            commentId: props.commentId,
          },
    )
    // Close the report dialog first so AppModal restores focus to the "..." button;
    // then open the thank-you popup so closing it returns focus to that same "..." button.
    emit('close')
    await nextTick()
    await nextTick()
    thanksOpen.value = true
  } catch (e) {
    serverError.value = e instanceof Error ? e.message : 'Could not submit report.'
  } finally {
    sending.value = false
  }
}

function closeThanks() {
  thanksOpen.value = false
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
      <fieldset class="report-reason-fieldset">
        <legend class="report-reason-legend">Why are you reporting this?</legend>
        <div class="report-radio-list">
          <label
            v-for="option in REPORT_REASON_OPTIONS"
            :key="option.value"
            class="report-radio-option"
            :class="{ 'is-selected': reason === option.value }"
          >
            <input
              v-model="reason"
              type="radio"
              :name="radioGroupName"
              :value="option.value"
              :disabled="sending"
              @change="onReasonChange(option.value)"
            />
            <span>{{ option.label }}</span>
          </label>
        </div>
      </fieldset>
      <p v-if="submitted && reasonError" class="error">{{ reasonError }}</p>

      <p class="sr-only" aria-live="polite">{{ liveAnnouncement }}</p>

      <div v-if="isOtherSelected" class="report-details-field stack">
        <label :for="detailsInputId" class="report-details-label">Tell us what is wrong</label>
        <textarea
          :id="detailsInputId"
          ref="detailsTextareaRef"
          v-model="details"
          rows="4"
          placeholder="Describe the problem (5 to 300 characters)"
          :disabled="sending"
          :aria-describedby="detailsDescribedBy"
          :aria-invalid="submitted && Boolean(detailsError)"
        ></textarea>
        <span :id="counterId" class="field-hint report-details-counter">
          {{ trimmedDetailsLength }} / 300 characters
        </span>
        <p v-if="submitted && detailsError" :id="detailsErrorId" class="error">
          {{ detailsError }}
        </p>
      </div>

      <p v-if="serverError" class="error" role="alert">{{ serverError }}</p>

      <div class="row end modal-actions">
        <button type="button" class="btn" :disabled="sending" @click="emit('close')">
          Cancel
        </button>
        <button type="submit" class="btn btn-primary" :disabled="sending">
          {{ sending ? 'Sending...' : 'Submit report' }}
        </button>
      </div>
    </form>
  </AppModal>

  <AppModal
    :open="thanksOpen"
    title="Report submitted"
    title-id="report-thanks-title"
    @close="closeThanks"
  >
    <div class="stack">
      <p>Thank you for your report. A moderator will review it.</p>
      <div class="row end modal-actions">
        <button ref="okButtonRef" type="button" class="btn btn-primary" @click="closeThanks">
          OK
        </button>
      </div>
    </div>
  </AppModal>
</template>
