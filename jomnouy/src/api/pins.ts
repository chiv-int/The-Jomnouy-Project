import { http } from '@/api/http'
import type { Pin } from '@/types'

export const pinsApi = {
  listForUser(userId: number): Promise<Pin[]> {
    return http<Pin[]>(`/pins?userId=${userId}`)
  },

  // The user's id comes from the verified JWT on the server.
  create(postId: number): Promise<Pin> {
    return http<Pin>('/pins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postId }),
    })
  },

  remove(id: number): Promise<void> {
    return http<void>(`/pins/${id}`, { method: 'DELETE' })
  },
}
