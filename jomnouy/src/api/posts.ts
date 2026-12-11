import { http } from '@/api/http'
import type { Category, NewPost, Post, UpdatePost } from '@/types'

export interface PostFilters {
  category?: Category | 'All'
  q?: string
  userId?: number
  order?: 'desc' | 'asc'
}

export const postsApi = {
  list(filters: PostFilters = {}): Promise<Post[]> {
    const params = new URLSearchParams({
      _sort: 'id',
      _order: filters.order ?? 'desc',
    })
    if (filters.category && filters.category !== 'All') params.set('category', filters.category)
    if (filters.q) params.set('q', filters.q)
    if (filters.userId) params.set('userId', String(filters.userId))
    return http<Post[]>(`/posts?${params.toString()}`)
  },

  listByIds(ids: number[]): Promise<Post[]> {
    if (ids.length === 0) return Promise.resolve([])
    const params = new URLSearchParams()
    ids.forEach((id) => params.append('id', String(id)))
    return http<Post[]>(`/posts?${params.toString()}`)
  },

  get(id: number): Promise<Post> {
    return http<Post>(`/posts/${id}`)
  },

  // Author details are looked up on the server from userId; do not send authorName.
  create(data: NewPost, userId: number): Promise<Post> {
    return http<Post>('/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...data,
        userId,
        isClosed: false,
        createdAt: new Date().toISOString(),
      }),
    })
  },

  update(id: number, data: UpdatePost): Promise<Post> {
    return http<Post>(`/posts/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  },

  remove(id: number): Promise<void> {
    return http<void>(`/posts/${id}`, { method: 'DELETE' })
  },
}
