<script setup lang="ts">
import { useRoute } from 'vue-router'

const route = useRoute()

const items = [
  { name: 'moderation', label: 'Pending reports' },
  { name: 'moderation-banned', label: 'Banned users' },
  { name: 'moderation-content', label: 'All content' },
  { name: 'moderation-announcements', label: 'Announcements' },
] as const
</script>

<template>
  <aside class="mod-sidebar" aria-label="Moderation navigation">
    <div class="mod-sidebar-title">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
      <span>Moderation</span>
    </div>

    <nav class="mod-nav-list">
      <RouterLink
        v-for="item in items"
        :key="item.name"
        :to="{ name: item.name }"
        class="mod-nav-item"
        :class="{ 'is-active': route.name === item.name }"
      >
        {{ item.label }}
      </RouterLink>
    </nav>

    <div class="mod-sidebar-footer">
      <p class="mod-sidebar-note">
        Moderator tools manage content and community-wide user access.
      </p>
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
  </aside>
</template>
