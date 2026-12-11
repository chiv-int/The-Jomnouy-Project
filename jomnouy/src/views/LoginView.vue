<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'

const router = useRouter()
const session = useSessionStore()

const email = ref('')
const password = ref('')
const showPassword = ref(false)
const submitted = ref(false)
const submitting = ref(false)
const serverError = ref('')
const infoMessage = ref('')

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const errors = computed(() => {
  const trimmedEmail = email.value.trim()
  return {
    email: !trimmedEmail || !EMAIL_RE.test(trimmedEmail) ? 'Enter a valid email address.' : '',
    password: password.value.length === 0 ? 'Enter your password.' : '',
  }
})

const isValid = computed(() => !errors.value.email && !errors.value.password)

function handleForgotPassword() {
  infoMessage.value = 'Password reset will be connected when authentication is added in M3.'
}

async function submit() {
  submitted.value = true
  serverError.value = ''
  infoMessage.value = ''

  if (!isValid.value) {
    serverError.value = 'Incorrect email or password.'
    return
  }

  submitting.value = true
  try {
    // UI-ready preview until M3 adds POST /auth/login.
    await new Promise((resolve) => setTimeout(resolve, 350))

    const normalizedEmail = email.value.trim().toLowerCase()
    if (password.value === 'wrong' || normalizedEmail === 'wrong@example.com') {
      serverError.value = 'Incorrect email or password.'
      return
    }

    await session.loadUsers()
    const targetRole = normalizedEmail.includes('mod') ? 'moderator' : 'member'
    const matchingUser = session.users.find((u) => u.role === targetRole)
    if (matchingUser) {
      session.setCurrentUser(matchingUser.id)
    }
    await router.push({ name: 'home' })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="auth-page">
    <RouterLink :to="{ name: 'home' }" class="auth-brand">Jomnouy</RouterLink>

    <section class="auth-card" aria-labelledby="login-heading">
      <div class="auth-header">
        <h1 id="login-heading">Log in to Jomnouy</h1>
        <p class="muted">Welcome back to your community.</p>
      </div>

      <div v-if="serverError" class="auth-error-banner" role="alert">
        {{ serverError }}
      </div>

      <div v-if="infoMessage" class="notice" role="status">
        {{ infoMessage }}
      </div>

      <form class="auth-form" novalidate @submit.prevent="submit">
        <div class="auth-field">
          <label for="login-email" class="auth-label">Email</label>
          <input
            id="login-email"
            v-model="email"
            type="email"
            autocomplete="email"
            placeholder="you@example.com"
            class="auth-input"
            :class="{ 'is-invalid': submitted && errors.email }"
          />
          <p v-if="submitted && errors.email" class="auth-field-error">{{ errors.email }}</p>
          <p v-else class="auth-field-hint">Use the email linked to your account.</p>
        </div>

        <div class="auth-field">
          <label for="login-password" class="auth-label">Password</label>
          <div class="password-input-wrap" :class="{ 'is-invalid': submitted && errors.password }">
            <input
              id="login-password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="current-password"
              placeholder="Enter your password"
              class="auth-input password-input"
            />
            <button
              type="button"
              class="btn-password-toggle"
              @click="showPassword = !showPassword"
            >
              {{ showPassword ? 'Hide' : 'Show' }}
            </button>
          </div>
          <p v-if="submitted && errors.password" class="auth-field-error">
            {{ errors.password }}
          </p>
          <p v-else class="auth-field-hint">Enter your account password.</p>
        </div>

        <button type="submit" class="btn btn-primary auth-submit-btn" :disabled="submitting">
          {{ submitting ? 'Logging in…' : 'Log in' }}
        </button>
      </form>

      <div class="auth-footer-links">
        <RouterLink :to="{ name: 'signup' }" class="auth-link">Create an account</RouterLink>
        <button type="button" class="auth-link-btn" @click="handleForgotPassword">
          Forgot password?
        </button>
      </div>

      <p class="auth-m3-note">
        UI preview — connects to real JWT authentication in Milestone 3.
      </p>
    </section>
  </main>
</template>
