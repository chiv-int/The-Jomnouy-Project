<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import AppHeader from '@/components/AppHeader.vue'
import SideBar from '@/components/SideBar.vue'
import { useNotificationPolling } from '@/composables/useNotificationPolling'

const route = useRoute()
const isMobileNavOpen = ref(false)

// Starts unread-count polling while logged in, resets and stops on logout / unmount.
useNotificationPolling()

const hideShell = computed(() => Boolean(route.meta.hideShell))
const hideMainSidebar = computed(() => Boolean(route.meta.hideMainSidebar))

function toggleMobileNav() {
  isMobileNavOpen.value = !isMobileNavOpen.value
}

function closeMobileNav() {
  isMobileNavOpen.value = false
}
</script>

<template>
  <RouterView v-if="hideShell" />

  <div v-else class="app-layout">
    <AppHeader :hide-menu-btn="hideMainSidebar" @toggle-menu="toggleMobileNav" />
    <SideBar v-if="!hideMainSidebar" :is-open="isMobileNavOpen" @close="closeMobileNav" />
    <div class="app-main" :class="{ 'app-main-full': hideMainSidebar }">
      <RouterView />
    </div>
  </div>
</template>
