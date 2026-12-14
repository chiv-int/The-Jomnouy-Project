<script setup lang="ts">
import StatePanel from '@/components/StatePanel.vue'
</script>

<template>
  <div class="page narrow stack">
    <StatePanel title="Page not found" message="This page does not exist."> </StatePanel>
    <div>
      <RouterLink
        :to="{ name: 'home' }"
        class="btn-back-arrow"
        aria-label="Back to feed"
        title="Back to feed"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <line x1="19" y1="12" x2="5" y2="12" />
          <polyline points="12 19 5 12 12 5" />
        </svg>
      </RouterLink>
    </div>
  </div>
</template>
