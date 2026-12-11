<script setup lang="ts">
import AppModal from '@/components/AppModal.vue'

defineProps<{
  open: boolean
  title: string
  message?: string
  deleting?: boolean
  error?: string
}>()

const emit = defineEmits<{
  close: []
  confirm: []
}>()
</script>

<template>
  <AppModal
    :open="open"
    :title="title"
    title-id="confirm-delete-modal-title"
    :busy="deleting"
    @close="emit('close')"
  >
    <div class="stack">
      <p>{{ message ?? 'Are you sure? This action cannot be undone.' }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <div class="row end modal-actions">
        <button type="button" class="btn" :disabled="deleting" @click="emit('close')">
          Cancel
        </button>
        <button
          type="button"
          class="btn btn-danger"
          :disabled="deleting"
          @click="emit('confirm')"
        >
          {{ deleting ? 'Deleting...' : 'Delete' }}
        </button>
      </div>
    </div>
  </AppModal>
</template>
