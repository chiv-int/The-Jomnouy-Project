import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { authApi } from '@/api/auth'
import { usersApi } from '@/api/users'
import { setAuthToken, setUnauthorizedHandler } from '@/api/http'
import type { ChangePasswordInput, RegisterInput, Role, User, UserMe } from '@/types'

const TOKEN_KEY = 'jomnouy-token'

// Holds the logged-in user and JWT for the whole app.
// The token is kept in localStorage so refreshing the page keeps the user signed in.
export const useSessionStore = defineStore('session', () => {
  const token = ref<string | null>(localStorage.getItem(TOKEN_KEY))
  const currentUser = ref<User | null>(null)
  const accountDetails = ref<UserMe | null>(null)
  const settingsLoading = ref(false)
  const settingsError = ref<string | null>(null)
  const ready = ref(false)

  const isLoggedIn = computed(() => currentUser.value !== null)
  const role = computed<Role | null>(() => currentUser.value?.role ?? null)
  const isModerator = computed(() => currentUser.value?.role === 'moderator')

  function syncPublicUser(me: UserMe) {
    // Keep public currentUser free of private fields like phone.
    currentUser.value = {
      id: me.id,
      username: me.username,
      displayName: me.displayName,
      role: me.role,
    }
  }

  function setToken(next: string | null) {
    token.value = next
    setAuthToken(next)
    if (next) {
      localStorage.setItem(TOKEN_KEY, next)
    } else {
      localStorage.removeItem(TOKEN_KEY)
    }
  }

  function logout() {
    setToken(null)
    currentUser.value = null
    accountDetails.value = null
    settingsError.value = null
  }

  // If any request comes back 401 while we had a token, clear the expired session.
  setUnauthorizedHandler(logout)

  async function login(email: string, password: string) {
    const res = await authApi.login({ email, password })
    setToken(res.accessToken)
    currentUser.value = res.user
    return res.user
  }

  async function register(data: RegisterInput) {
    await authApi.register(data)
    // Sign in right away so the new user gets a JWT immediately.
    return login(data.email, data.password)
  }

  // Called once before mounting the router so protected routes know who is logged in.
  async function restore() {
    if (!token.value) {
      setAuthToken(null)
      currentUser.value = null
      ready.value = true
      return
    }

    setAuthToken(token.value)
    try {
      currentUser.value = await authApi.me()
    } catch {
      logout()
    } finally {
      ready.value = true
    }
  }

  // Loads GET /users/me (including private phone) for the Settings page.
  async function loadAccountSettings() {
    settingsLoading.value = true
    settingsError.value = null
    try {
      const me = await usersApi.getMe()
      accountDetails.value = me
      syncPublicUser(me)
    } catch (e) {
      settingsError.value = e instanceof Error ? e.message : 'Could not load account settings.'
    } finally {
      settingsLoading.value = false
    }
  }

  // Updates displayName and username via PATCH /users/me and refreshes the active session user.
  async function updateProfile(data: { displayName: string; username: string }) {
    const updated = await usersApi.updateMe(data)
    accountDetails.value = updated
    syncPublicUser(updated)
    return updated
  }

  // Updates or removes phone via PATCH /users/me (phone stays private inside accountDetails only).
  async function updatePhone(phone: string | null) {
    const updated = await usersApi.updateMe({ phone })
    accountDetails.value = updated
    syncPublicUser(updated)
    return updated
  }

  async function changePassword(data: ChangePasswordInput) {
    await usersApi.changePassword(data)
  }

  async function checkUsernameAvailable(username: string): Promise<boolean> {
    const res = await usersApi.checkUsernameAvailable(username)
    return res.available
  }

  return {
    token,
    currentUser,
    accountDetails,
    settingsLoading,
    settingsError,
    ready,
    isLoggedIn,
    role,
    isModerator,
    login,
    register,
    logout,
    restore,
    loadAccountSettings,
    updateProfile,
    updatePhone,
    changePassword,
    checkUsernameAvailable,
  }
})
