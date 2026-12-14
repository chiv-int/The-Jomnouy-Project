import { http } from '@/api/http'
import type { ChangePasswordInput, UpdateMeInput, User, UserMe } from '@/types'

export const usersApi = {
  list(): Promise<User[]> {
    return http<User[]>('/users')
  },

  get(id: number): Promise<User> {
    return http<User>(`/users/${id}`)
  },

  search(q: string): Promise<User[]> {
    const params = new URLSearchParams({ q })
    return http<User[]>(`/users?${params.toString()}`)
  },

  // Private settings endpoints (require JWT; act only on the user in the token).
  getMe(): Promise<UserMe> {
    return http<UserMe>('/users/me')
  },

  updateMe(data: UpdateMeInput): Promise<UserMe> {
    return http<UserMe>('/users/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  },

  changePassword(data: ChangePasswordInput): Promise<void> {
    return http<void>('/users/me/password', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  },

  checkUsernameAvailable(username: string): Promise<{ available: boolean }> {
    const params = new URLSearchParams({ username })
    return http<{ available: boolean }>(`/users/username-available?${params.toString()}`)
  },
}
