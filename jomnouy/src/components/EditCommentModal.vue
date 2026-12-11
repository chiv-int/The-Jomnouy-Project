<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppModal from '@/components/AppModal.vue'
import { usePostsStore } from '@/stores/posts'
import type { PostComment } from '@/types'

const props = defineProps<{
  open: boolean
  comment: PostComment | null
}>()

const emit = defineEmits<{
  close: []
  saved: [comment: PostComment]
}>()

const postsStore = usePostsStore()

// Kept local to the modal: unsaved comment text resets on Cancel/Escape (no drafts).
const content = ref('')
const submitted = ref(false)
const saving = ref(false)
const serverError = ref('')

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen && props.comment) {
      content.value = props.comment.content
      submitted.value = false
      saving.value = false
      serverError.value = ''
    }
  },
)

const contentError = computed(() => (content.value.trim() ? '' : 'Content is required.'))

async function handleSave() {
  submitted.value = true
  serverError.value = ''
  if (contentError.value || !props.comment) return

  saving.value = true
  try {
    const updated = await postsStore.updateComment(props.comment.id, content.value.trim())
    emit('saved', updated)
    emit('close')
  } catch (e) {
    serverError.value = e instanceof Error ? e.message : 'Could not save comment.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppModal
    :open="open"
    title="Edit comment"
    :title-id="`edit-comment-title-${comment?.id ?? 'none'}`"
    :busy="saving"
    @close="emit('close')"
  >
    <form class="stack" novalidate @submit.prevent="handleSave">
      <label>
        Comment
        <textarea v-model="content" rows="4" placeholder="Update your comment"></textarea>
      </label>
      <p v-if="submitted && contentError" class="error">{{ contentError }}</p>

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
