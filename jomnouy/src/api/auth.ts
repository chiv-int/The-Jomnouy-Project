import { http } from '@/api/http'
import type { LoginInput, RegisterInput, User } from '@/types'

export interface LoginResponse {
  accessToken: string
  user: User
}

export const authApi = {
  register(data: RegisterInput): Promise<User> {
    return http<User>('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  },

  login(data: LoginInput): Promise<LoginResponse> {
    return http<LoginResponse>('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  },

  me(): Promise<User> {
    return http<User>('/auth/me')
  },
}
