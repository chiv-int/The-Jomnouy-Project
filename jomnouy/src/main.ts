import '@fontsource/reddit-sans/400.css'
import '@fontsource/reddit-sans/500.css'
import '@fontsource/reddit-sans/600.css'
import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { useSessionStore } from './stores/session'

async function start() {
  const app = createApp(App)
  const pinia = createPinia()

  app.use(pinia)

  // Restore any saved JWT before installing the router so route guards see the real user.
  const session = useSessionStore(pinia)
  await session.restore()

  app.use(router)
  app.mount('#app')
}

void start()
