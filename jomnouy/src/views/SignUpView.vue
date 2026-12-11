<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()

const name = ref('')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const showPassword = ref(false)
const showConfirmPassword = ref(false)
const submitted = ref(false)
const submitting = ref(false)
const successMessage = ref('')

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const errors = computed(() => {
  const trimmedName = name.value.trim()
  const trimmedEmail = email.value.trim()
  const hasNumber = /\d/.test(password.value)

  return {
    name: trimmedName.length < 2 ? 'Enter your name (at least 2 characters).' : '',
    email: !trimmedEmail || !EMAIL_RE.test(trimmedEmail) ? 'Enter a valid email address.' : '',
    password:
      password.value.length < 8 || !hasNumber
        ? 'Password must be at least 8 characters and include a number.'
        : '',
    confirmPassword:
      confirmPassword.value !== password.value ? 'Passwords do not match.' : '',
  }
})

const isValid = computed(
  () =>
    !errors.value.name &&
    !errors.value.email &&
    !errors.value.password &&
    !errors.value.confirmPassword,
)

async function submit() {
  submitted.value = true
  successMessage.value = ''
  if (!isValid.value) return

  submitting.value = true
  try {
    // UI-ready preview until M3 adds POST /auth/register.
    await new Promise((resolve) => setTimeout(resolve, 350))
    successMessage.value =
      'Account details validated! Real registration connects to the API in Milestone 3.'
    await router.push({ name: 'login' })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="auth-page">
    <RouterLink :to="{ name: 'home' }" class="auth-brand">Jomnouy</RouterLink>

    <section class="auth-card" aria-labelledby="signup-heading">
      <div class="auth-header">
        <h1 id="signup-heading">Create your account</h1>
        <p class="muted">Join your local community.</p>
      </div>

      <div v-if="successMessage" class="notice" role="status">
        {{ successMessage }}
      </div>

      <form class="auth-form" novalidate @submit.prevent="submit">
        <div class="auth-field">
          <label for="signup-name" class="auth-label">Name</label>
          <input
            id="signup-name"
            v-model="name"
            type="text"
            autocomplete="name"
            placeholder="Your name"
            class="auth-input"
            :class="{ 'is-invalid': submitted && errors.name }"
          />
          <p v-if="submitted && errors.name" class="auth-field-error">{{ errors.name }}</p>
        </div>

        <div class="auth-field">
          <label for="signup-email" class="auth-label">Email</label>
          <input
            id="signup-email"
            v-model="email"
            type="email"
            autocomplete="email"
            placeholder="you@example.com"
            class="auth-input"
            :class="{ 'is-invalid': submitted && errors.email }"
          />
          <p v-if="submitted && errors.email" class="auth-field-error">{{ errors.email }}</p>
        </div>

        <div class="auth-field">
          <label for="signup-password" class="auth-label">Password</label>
          <div class="password-input-wrap" :class="{ 'is-invalid': submitted && errors.password }">
            <input
              id="signup-password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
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
          <p v-else class="auth-field-hint">At least 8 characters, with a number.</p>
        </div>

        <div class="auth-field">
          <label for="signup-confirm" class="auth-label">Confirm password</label>
          <div
            class="password-input-wrap"
            :class="{ 'is-invalid': submitted && errors.confirmPassword }"
          >
            <input
              id="signup-confirm"
              v-model="confirmPassword"
              :type="showConfirmPassword ? 'text' : 'password'"
              autocomplete="new-password"
              placeholder="Re-enter your password"
              class="auth-input password-input"
            />
            <button
              type="button"
              class="btn-password-toggle"
              @click="showConfirmPassword = !showConfirmPassword"
            >
              {{ showConfirmPassword ? 'Hide' : 'Show' }}
            </button>
          </div>
          <p v-if="submitted && errors.confirmPassword" class="auth-field-error">
            {{ errors.confirmPassword }}
          </p>
        </div>

        <button type="submit" class="btn btn-primary auth-submit-btn" :disabled="submitting">
          {{ submitting ? 'Creating account…' : 'Create account' }}
        </button>
      </form>

      <div class="auth-footer-links">
        <RouterLink :to="{ name: 'login' }" class="auth-link">
          Already have an account? Log in
        </RouterLink>
        <p class="auth-rules-note">By signing up you agree to the community rules.</p>
      </div>

      <p class="auth-m3-note">
        UI preview — connects to real registration in Milestone 3.
      </p>
    </section>
  </main>
</template>
