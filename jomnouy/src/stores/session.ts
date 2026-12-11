import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { usersApi } from '@/api/users'
import type { Role, User } from '@/types'

// Holds the active user before real login is added in Week 8.
// Users are loaded from GET /users so the header can switch between seeded accounts.
export const useSessionStore = defineStore('session', () => {
  const users = ref<User[]>([
    { id: 1, username: 'dara', displayName: 'Dara', role: 'member' },
  ])
  const currentUser = ref<User>({
    id: 1,
    username: 'dara',
    displayName: 'Dara',
    role: 'member',
  })

  const role = computed<Role>(() => currentUser.value.role)
  const isModerator = computed(() => role.value === 'moderator')

  async function loadUsers() {
    try {
      const list = await usersApi.list()
      if (list.length === 0) return
      users.value = list
      const matching = list.find((u) => u.id === currentUser.value.id)
      currentUser.value = matching ?? list[0]!
    } catch {
      // Keep the fallback default user if the backend is temporarily offline.
    }
  }

  function setCurrentUser(userId: number) {
    const found = users.value.find((u) => u.id === userId)
    if (found) {
      currentUser.value = found
    }
  }

  return { users, currentUser, role, isModerator, loadUsers, setCurrentUser }
})
