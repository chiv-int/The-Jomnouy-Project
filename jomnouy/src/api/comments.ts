import { http } from '@/api/http'
import type { NewComment, PostComment, UpdateComment } from '@/types'

export const commentsApi = {
  listAll(): Promise<PostComment[]> {
    return http<PostComment[]>('/comments')
  },

  listForPost(postId: number): Promise<PostComment[]> {
    return http<PostComment[]>(`/comments?postId=${postId}`)
  },

  create(data: NewComment): Promise<PostComment> {
    return http<PostComment>('/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  },

  update(id: number, data: UpdateComment): Promise<PostComment> {
    return http<PostComment>(`/comments/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  },

  uploadImage(id: number, file: File): Promise<PostComment> {
    const formData = new FormData()
    formData.append('image', file)
    return http<PostComment>(`/comments/${id}/image`, {
      method: 'POST',
      body: formData,
    })
  },

  remove(id: number): Promise<void> {
    return http<void>(`/comments/${id}`, { method: 'DELETE' })
  },
}
