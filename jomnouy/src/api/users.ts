import { http } from '@/api/http'
import type {
  BannedUserRecord,
  ChangePasswordInput,
  PageResult,
  UpdateMeInput,
  User,
  UserMe,
} from '@/types'

export interface UserListFilters {
  page?: number
  pageSize?: number
  sort?: 'id' | 'username' | 'displayName'
  order?: 'asc' | 'desc'
}

export interface BannedListFilters {
  page?: number
  pageSize?: number
  sort?: 'id' | 'bannedAt' | 'username'
  order?: 'asc' | 'desc'
}

export const usersApi = {
  list(filters: UserListFilters = {}): Promise<PageResult<User>> {
    const params = new URLSearchParams()
    if (filters.sort) params.set('_sort', filters.sort)
    if (filters.order) params.set('_order', filters.order)
    if (filters.page) params.set('page', String(filters.page))
    if (filters.pageSize) params.set('pageSize', String(filters.pageSize))
    const qs = params.toString()
    return http<PageResult<User>>(qs ? `/users?${qs}` : '/users')
  },

  get(id: number): Promise<User> {
    return http<User>(`/users/${id}`)
  },

  // Search mode (?q=) still returns an array of up to 10 matching users.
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

  // Moderator-only paginated ban endpoints.
  listBanned(filters: BannedListFilters = {}): Promise<PageResult<BannedUserRecord>> {
    const params = new URLSearchParams()
    if (filters.sort) params.set('_sort', filters.sort)
    if (filters.order) params.set('_order', filters.order)
    if (filters.page) params.set('page', String(filters.page))
    if (filters.pageSize) params.set('pageSize', String(filters.pageSize))
    const qs = params.toString()
    return http<PageResult<BannedUserRecord>>(qs ? `/users/banned?${qs}` : '/users/banned')
  },

  ban(id: number, reason?: string): Promise<BannedUserRecord> {
    return http<BannedUserRecord>(`/users/${id}/ban`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reason ? { reason } : {}),
    })
  },

  unban(id: number): Promise<BannedUserRecord> {
    return http<BannedUserRecord>(`/users/${id}/unban`, { method: 'PATCH' })
  },
}
