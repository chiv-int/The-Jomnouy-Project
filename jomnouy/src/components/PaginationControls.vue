<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    page: number
    totalPages: number
    total: number
    itemLabel?: string
    ariaLabel?: string
  }>(),
  {
    itemLabel: 'items',
    ariaLabel: 'Pagination',
  },
)

const emit = defineEmits<{
  change: [page: number]
}>()

function go(nextPage: number) {
  if (nextPage < 1 || nextPage > props.totalPages || nextPage === props.page) return
  emit('change', nextPage)
}
</script>

<template>
  <nav v-if="totalPages > 1" class="pagination-bar" :aria-label="ariaLabel">
    <button
      type="button"
      class="btn btn-sm"
      :disabled="page <= 1"
      @click="go(page - 1)"
    >
      Previous
    </button>
    <span class="muted">
      Page {{ page }} of {{ totalPages }} ({{ total }} {{ itemLabel }})
    </span>
    <button
      type="button"
      class="btn btn-sm"
      :disabled="page >= totalPages"
      @click="go(page + 1)"
    >
      Next
    </button>
  </nav>
</template>
