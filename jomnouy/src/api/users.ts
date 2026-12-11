import { http } from '@/api/http'
import type { User } from '@/types'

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
}
