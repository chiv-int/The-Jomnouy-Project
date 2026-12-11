<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const progress = ref(45)
let timer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  timer = setInterval(() => {
    if (progress.value >= 100) {
      if (timer) clearInterval(timer)
      return
    }
    progress.value = Math.min(100, progress.value + 15)
  }, 350)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})

function enterBoard() {
  void router.push({ name: 'home' })
}
</script>

<template>
  <main class="splash-screen">
    <div class="splash-center">
      <h1 class="splash-brand">Jomnouy</h1>
      <p class="splash-tagline">Ask, help, rent and sell with people nearby.</p>

      <div
        class="splash-progress-track"
        role="progressbar"
        :aria-valuenow="progress"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div class="splash-progress-bar" :style="{ width: `${progress}%` }"></div>
      </div>

      <div class="splash-actions">
        <button type="button" class="btn btn-primary" @click="enterBoard">
          Continue to community board
        </button>
        <RouterLink :to="{ name: 'login' }" class="auth-link">Log in</RouterLink>
      </div>
    </div>
  </main>
</template>
