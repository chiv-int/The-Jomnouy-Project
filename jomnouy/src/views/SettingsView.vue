<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import SkeletonCard from '@/components/SkeletonCard.vue'
import StatePanel from '@/components/StatePanel.vue'
import { ApiError } from '@/api/http'
import { useSessionStore } from '@/stores/session'
import {
  LOWERCASE_USERNAME_RE,
  cleanPhoneNumber,
  maskPhoneNumber,
  validatePassword,
  validatePhoneNumber,
} from '@/utils/validation'

const session = useSessionStore()
const { accountDetails, settingsLoading, settingsError } = storeToRefs(session)

// --- Section 1: Profile (local form state, no drafts saved until Save succeeds) ---
const displayName = ref('')
const username = ref('')
const profileSubmitted = ref(false)
const profileSaving = ref(false)
const profileServerError = ref('')
const usernameServerError = ref('')
const profileSuccess = ref('')

// Debounced live username availability hint (convenience only; server 409 is authoritative).
const availabilityStatus = ref<'idle' | 'checking' | 'available' | 'taken'>('idle')
let availabilityTimer: ReturnType<typeof setTimeout> | null = null
let latestAvailabilityRequestId = 0

// --- Section 2: Password ---
const currentPassword = ref('')
const newPassword = ref('')
const confirmNewPassword = ref('')
const showCurrentPassword = ref(false)
const showNewPassword = ref(false)
const showConfirmPassword = ref(false)
const passwordSubmitted = ref(false)
const passwordSaving = ref(false)
const currentPasswordServerError = ref('')
const passwordServerError = ref('')
const passwordSuccess = ref('')

// --- Section 3: Phone number ---
const phoneInput = ref('')
const phoneSubmitted = ref(false)
const phoneSaving = ref(false)
const phoneRemoving = ref(false)
const phoneServerError = ref('')
const phoneSuccess = ref('')

// Track auto-dismiss timers so we clear them cleanly on unmount.
const successTimers = new Set<ReturnType<typeof setTimeout>>()

function flashSuccess(target: { value: string }, message: string) {
  target.value = message
  const timer = setTimeout(() => {
    if (target.value === message) {
      target.value = ''
    }
    successTimers.delete(timer)
  }, 3500)
  successTimers.add(timer)
}

function clearAvailabilityTimer() {
  if (availabilityTimer !== null) {
    clearTimeout(availabilityTimer)
    availabilityTimer = null
  }
}

async function load() {
  await session.loadAccountSettings()
  if (accountDetails.value) {
    displayName.value = accountDetails.value.displayName
    username.value = accountDetails.value.username
    phoneInput.value = ''
    availabilityStatus.value = 'idle'
    profileSubmitted.value = false
    usernameServerError.value = ''
    profileServerError.value = ''
    phoneSubmitted.value = false
    phoneServerError.value = ''
  }
}

onMounted(() => {
  void load()
})

onUnmounted(() => {
  clearAvailabilityTimer()
  for (const timer of successTimers) {
    clearTimeout(timer)
  }
  successTimers.clear()
})

// Profile validation
const profileErrors = computed(() => {
  const trimmedName = displayName.value.trim()
  const trimmedUser = username.value.trim()
  return {
    displayName:
      trimmedName.length < 1 || trimmedName.length > 30
        ? 'Display name must be 1 to 30 characters.'
        : '',
    username: !LOWERCASE_USERNAME_RE.test(trimmedUser)
      ? 'Username must be 3 to 20 lowercase letters, digits, or underscores.'
      : '',
  }
})

// Debounced 400ms check whenever the user edits username to a valid value different from current.
watch(username, (val) => {
  usernameServerError.value = ''
  clearAvailabilityTimer()
  latestAvailabilityRequestId++

  const trimmed = val.trim()
  const current = accountDetails.value?.username ?? ''

  if (!LOWERCASE_USERNAME_RE.test(trimmed) || trimmed === current) {
    availabilityStatus.value = 'idle'
    return
  }

  availabilityStatus.value = 'checking'
  const requestId = ++latestAvailabilityRequestId
  availabilityTimer = setTimeout(async () => {
    try {
      const available = await session.checkUsernameAvailable(trimmed)
      if (requestId === latestAvailabilityRequestId) {
        availabilityStatus.value = available ? 'available' : 'taken'
      }
    } catch {
      if (requestId === latestAvailabilityRequestId) {
        availabilityStatus.value = 'idle'
      }
    }
  }, 400)
})

const availabilityText = computed(() => {
  if (availabilityStatus.value === 'available') return 'Available'
  if (availabilityStatus.value === 'taken') return 'Already taken'
  return ''
})

async function saveProfile() {
  profileSubmitted.value = true
  profileServerError.value = ''
  usernameServerError.value = ''
  profileSuccess.value = ''

  if (profileErrors.value.displayName || profileErrors.value.username) return

  profileSaving.value = true
  try {
    const updated = await session.updateProfile({
      displayName: displayName.value.trim(),
      username: username.value.trim(),
    })
    displayName.value = updated.displayName
    username.value = updated.username
    availabilityStatus.value = 'idle'
    profileSubmitted.value = false
    flashSuccess(profileSuccess, 'Saved.')
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) {
      usernameServerError.value = 'That username is already taken.'
    } else {
      profileServerError.value = e instanceof Error ? e.message : 'Could not save profile.'
    }
  } finally {
    profileSaving.value = false
  }
}

// Password validation (reuses validatePassword from @/utils/validation)
const passwordErrors = computed(() => ({
  currentPassword: currentPassword.value.length === 0 ? 'Enter your current password.' : '',
  newPassword: validatePassword(newPassword.value),
  confirmNewPassword:
    confirmNewPassword.value !== newPassword.value ? 'Passwords do not match.' : '',
}))

watch(currentPassword, () => {
  currentPasswordServerError.value = ''
})

async function savePassword() {
  passwordSubmitted.value = true
  currentPasswordServerError.value = ''
  passwordServerError.value = ''
  passwordSuccess.value = ''

  if (
    passwordErrors.value.currentPassword ||
    passwordErrors.value.newPassword ||
    passwordErrors.value.confirmNewPassword
  ) {
    return
  }

  passwordSaving.value = true
  try {
    await session.changePassword({
      currentPassword: currentPassword.value,
      newPassword: newPassword.value,
    })
    currentPassword.value = ''
    newPassword.value = ''
    confirmNewPassword.value = ''
    passwordSubmitted.value = false
    flashSuccess(passwordSuccess, 'Password changed.')
  } catch (e) {
    if (
      e instanceof ApiError &&
      e.status === 400 &&
      e.message.toLowerCase().includes('current password is incorrect')
    ) {
      currentPasswordServerError.value = 'Current password is incorrect.'
    } else {
      passwordServerError.value = e instanceof Error ? e.message : 'Could not change password.'
    }
  } finally {
    passwordSaving.value = false
  }
}

// Phone validation
const phoneError = computed(() => validatePhoneNumber(phoneInput.value))
const maskedSavedPhone = computed(() =>
  accountDetails.value?.phone ? maskPhoneNumber(accountDetails.value.phone) : null,
)

watch(phoneInput, () => {
  phoneServerError.value = ''
})

async function savePhone() {
  phoneSubmitted.value = true
  phoneServerError.value = ''
  phoneSuccess.value = ''

  if (phoneError.value) return

  phoneSaving.value = true
  try {
    await session.updatePhone(cleanPhoneNumber(phoneInput.value))
    phoneInput.value = ''
    phoneSubmitted.value = false
    flashSuccess(phoneSuccess, 'Saved.')
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) {
      phoneServerError.value = 'This phone number is already connected to another account.'
    } else {
      phoneServerError.value = e instanceof Error ? e.message : 'Could not save phone number.'
    }
  } finally {
    phoneSaving.value = false
  }
}

async function removePhone() {
  phoneServerError.value = ''
  phoneSuccess.value = ''
  phoneRemoving.value = true
  try {
    await session.updatePhone(null)
    phoneInput.value = ''
    phoneSubmitted.value = false
    flashSuccess(phoneSuccess, 'Saved.')
  } catch (e) {
    phoneServerError.value = e instanceof Error ? e.message : 'Could not remove phone number.'
  } finally {
    phoneRemoving.value = false
  }
}
</script>

<template>
  <div class="page narrow stack">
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

    <h1>Settings</h1>

    <!-- Loading state -->
    <template v-if="settingsLoading">
      <SkeletonCard v-for="n in 3" :key="n" />
    </template>

    <!-- Error state -->
    <StatePanel
      v-else-if="settingsError"
      title="Could not load settings"
      :message="settingsError"
      action-label="Try again"
      @action="load"
    />

    <!-- Success state: three separate sections -->
    <template v-else-if="accountDetails">
      <!-- 1. Profile -->
      <section class="box pad stack settings-section" aria-labelledby="settings-profile-heading">
        <h2 id="settings-profile-heading">Profile</h2>

        <form class="stack" novalidate @submit.prevent="saveProfile">
          <div class="settings-field">
            <label for="settings-display-name" class="settings-label">Display name</label>
            <input
              id="settings-display-name"
              v-model="displayName"
              type="text"
              autocomplete="name"
              maxlength="30"
              :disabled="profileSaving"
            />
            <span class="field-hint">Other people can have the same display name.</span>
            <p v-if="profileSubmitted && profileErrors.displayName" class="error">
              {{ profileErrors.displayName }}
            </p>
          </div>

          <div class="settings-field">
            <label for="settings-username" class="settings-label">Username</label>
            <div class="settings-username-row">
              <div class="username-prefix-wrap">
                <span class="username-prefix" aria-hidden="true">@</span>
                <input
                  id="settings-username"
                  v-model="username"
                  type="text"
                  autocomplete="username"
                  maxlength="20"
                  :disabled="profileSaving"
                />
              </div>
              <span
                class="username-availability"
                :class="{
                  'is-available': availabilityStatus === 'available',
                  'is-taken': availabilityStatus === 'taken',
                }"
                aria-live="polite"
              >
                {{ availabilityText }}
              </span>
            </div>
            <span class="field-hint">
              3 to 20 lowercase letters, digits, and underscore.
            </span>
            <p v-if="profileSubmitted && profileErrors.username" class="error">
              {{ profileErrors.username }}
            </p>
            <p v-else-if="usernameServerError" class="error" role="alert">
              {{ usernameServerError }}
            </p>
          </div>

          <p v-if="profileServerError" class="error" role="alert">{{ profileServerError }}</p>
          <p v-if="profileSuccess" class="inline-success-msg" role="status">
            {{ profileSuccess }}
          </p>

          <div class="row end">
            <button type="submit" class="btn btn-primary" :disabled="profileSaving">
              {{ profileSaving ? 'Saving...' : 'Save' }}
            </button>
          </div>
        </form>
      </section>

      <!-- 2. Password -->
      <section class="box pad stack settings-section" aria-labelledby="settings-password-heading">
        <h2 id="settings-password-heading">Password</h2>

        <form class="stack" novalidate @submit.prevent="savePassword">
          <div class="settings-field">
            <label for="settings-current-password" class="settings-label">Current password</label>
            <div class="password-input-wrap">
              <input
                id="settings-current-password"
                v-model="currentPassword"
                :type="showCurrentPassword ? 'text' : 'password'"
                autocomplete="current-password"
                class="auth-input password-input"
                :disabled="passwordSaving"
              />
              <button
                type="button"
                class="btn-password-toggle"
                :disabled="passwordSaving"
                @click="showCurrentPassword = !showCurrentPassword"
              >
                {{ showCurrentPassword ? 'Hide' : 'Show' }}
              </button>
            </div>
            <p v-if="passwordSubmitted && passwordErrors.currentPassword" class="error">
              {{ passwordErrors.currentPassword }}
            </p>
            <p v-else-if="currentPasswordServerError" class="error" role="alert">
              {{ currentPasswordServerError }}
            </p>
          </div>

          <div class="settings-field">
            <label for="settings-new-password" class="settings-label">New password</label>
            <div class="password-input-wrap">
              <input
                id="settings-new-password"
                v-model="newPassword"
                :type="showNewPassword ? 'text' : 'password'"
                autocomplete="new-password"
                class="auth-input password-input"
                :disabled="passwordSaving"
              />
              <button
                type="button"
                class="btn-password-toggle"
                :disabled="passwordSaving"
                @click="showNewPassword = !showNewPassword"
              >
                {{ showNewPassword ? 'Hide' : 'Show' }}
              </button>
            </div>
            <span class="field-hint">8 to 72 characters, including at least one number.</span>
            <p v-if="passwordSubmitted && passwordErrors.newPassword" class="error">
              {{ passwordErrors.newPassword }}
            </p>
          </div>

          <div class="settings-field">
            <label for="settings-confirm-password" class="settings-label">
              Confirm new password
            </label>
            <div class="password-input-wrap">
              <input
                id="settings-confirm-password"
                v-model="confirmNewPassword"
                :type="showConfirmPassword ? 'text' : 'password'"
                autocomplete="new-password"
                class="auth-input password-input"
                :disabled="passwordSaving"
              />
              <button
                type="button"
                class="btn-password-toggle"
                :disabled="passwordSaving"
                @click="showConfirmPassword = !showConfirmPassword"
              >
                {{ showConfirmPassword ? 'Hide' : 'Show' }}
              </button>
            </div>
            <p v-if="passwordSubmitted && passwordErrors.confirmNewPassword" class="error">
              {{ passwordErrors.confirmNewPassword }}
            </p>
          </div>

          <p v-if="passwordServerError" class="error" role="alert">{{ passwordServerError }}</p>
          <p v-if="passwordSuccess" class="inline-success-msg" role="status">
            {{ passwordSuccess }}
          </p>

          <div class="row end">
            <button type="submit" class="btn btn-primary" :disabled="passwordSaving">
              {{ passwordSaving ? 'Saving...' : 'Save' }}
            </button>
          </div>
        </form>
      </section>

      <!-- 3. Phone number -->
      <section class="box pad stack settings-section" aria-labelledby="settings-phone-heading">
        <h2 id="settings-phone-heading">Phone number</h2>

        <div v-if="maskedSavedPhone" class="settings-saved-phone">
          <span>
            Saved number: <strong>{{ maskedSavedPhone }}</strong>
          </span>
          <button
            type="button"
            class="btn btn-sm btn-danger-outline"
            :disabled="phoneSaving || phoneRemoving"
            @click="removePhone"
          >
            {{ phoneRemoving ? 'Removing...' : 'Remove number' }}
          </button>
        </div>

        <form class="stack" novalidate @submit.prevent="savePhone">
          <div class="settings-field">
            <label for="settings-phone" class="settings-label">
              {{ maskedSavedPhone ? 'Replace phone number' : 'Phone number' }}
            </label>
            <input
              id="settings-phone"
              v-model="phoneInput"
              type="tel"
              autocomplete="tel"
              placeholder="+85512345678"
              :disabled="phoneSaving || phoneRemoving"
            />
            <span class="field-hint">Not verified. Only you can see this number.</span>
            <p v-if="phoneSubmitted && phoneError" class="error">{{ phoneError }}</p>
            <p v-else-if="phoneServerError" class="error" role="alert">{{ phoneServerError }}</p>
          </div>

          <p v-if="phoneSuccess" class="inline-success-msg" role="status">{{ phoneSuccess }}</p>

          <div class="row end">
            <button
              type="submit"
              class="btn btn-primary"
              :disabled="phoneSaving || phoneRemoving"
            >
              {{ phoneSaving ? 'Saving...' : 'Save' }}
            </button>
          </div>
        </form>
      </section>
    </template>
  </div>
</template>
