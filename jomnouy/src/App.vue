<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import AppHeader from '@/components/AppHeader.vue'
import SideBar from '@/components/SideBar.vue'
import { useSessionStore } from '@/stores/session'

const route = useRoute()
const session = useSessionStore()
const isMobileNavOpen = ref(false)

const hideShell = computed(() => Boolean(route.meta.hideShell))
const hideMainSidebar = computed(() => Boolean(route.meta.hideMainSidebar))

onMounted(() => {
  void session.loadUsers()
})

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
