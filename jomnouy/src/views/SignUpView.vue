<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'
import { USERNAME_RE, validatePassword } from '@/utils/validation'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()

const displayName = ref('')
const username = ref('')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const showPassword = ref(false)
const showConfirmPassword = ref(false)
const submitted = ref(false)
const submitting = ref(false)
const serverError = ref('')

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const errors = computed(() => {
  const trimmedName = displayName.value.trim()
  const trimmedUsername = username.value.trim()
  const trimmedEmail = email.value.trim()

  return {
    displayName:
      trimmedName.length < 1 || trimmedName.length > 50
        ? 'Enter a display name (1 to 50 characters).'
        : '',
    username: !USERNAME_RE.test(trimmedUsername)
      ? 'Username must be 3 to 20 letters, digits, or underscores.'
      : '',
    email: !trimmedEmail || !EMAIL_RE.test(trimmedEmail) ? 'Enter a valid email address.' : '',
    password: validatePassword(password.value),
    confirmPassword: confirmPassword.value !== password.value ? 'Passwords do not match.' : '',
  }
})

const isValid = computed(
  () =>
    !errors.value.displayName &&
    !errors.value.username &&
    !errors.value.email &&
    !errors.value.password &&
    !errors.value.confirmPassword,
)

function safeRedirect(): string | null {
  const raw = route.query.redirect
  if (typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw
  }
  return null
}

async function submit() {
  submitted.value = true
  serverError.value = ''
  if (!isValid.value) return

  submitting.value = true
  try {
    await session.register({
      displayName: displayName.value.trim(),
      username: username.value.trim(),
      email: email.value.trim(),
      password: password.value,
    })
    const nextPath = safeRedirect()
    await router.push(nextPath ?? { name: 'home' })
  } catch (e) {
    serverError.value = e instanceof Error ? e.message : 'Could not create your account.'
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

      <div v-if="serverError" class="auth-error-banner" role="alert">
        {{ serverError }}
      </div>

      <form class="auth-form" novalidate @submit.prevent="submit">
        <div class="auth-field">
          <label for="signup-name" class="auth-label">Display name</label>
          <input
            id="signup-name"
            v-model="displayName"
            type="text"
            autocomplete="name"
            maxlength="50"
            placeholder="Your name"
            class="auth-input"
            :class="{ 'is-invalid': submitted && errors.displayName }"
          />
          <p v-if="submitted && errors.displayName" class="auth-field-error">
            {{ errors.displayName }}
          </p>
        </div>

        <div class="auth-field">
          <label for="signup-username" class="auth-label">Username</label>
          <input
            id="signup-username"
            v-model="username"
            type="text"
            autocomplete="username"
            maxlength="20"
            placeholder="e.g. sokha_12"
            class="auth-input"
            :class="{ 'is-invalid': submitted && errors.username }"
          />
          <p v-if="submitted && errors.username" class="auth-field-error">
            {{ errors.username }}
          </p>
          <p v-else class="auth-field-hint">3–20 letters, digits, or underscores (saved lowercase).</p>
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
        <RouterLink
          :to="
            route.query.redirect
              ? { name: 'login', query: { redirect: route.query.redirect } }
              : { name: 'login' }
          "
          class="auth-link"
        >
          Already have an account? Log in
        </RouterLink>
        <p class="auth-rules-note">By signing up you agree to the community rules.</p>
      </div>
    </section>
  </main>
</template>
