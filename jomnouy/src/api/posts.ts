import { http } from '@/api/http'
import type { Category, NewPost, PageResult, Post, UpdatePost } from '@/types'

export interface PostFilters {
  category?: Category | 'All'
  q?: string
  userId?: number
  order?: 'desc' | 'asc'
  page?: number
  pageSize?: number
}

function toSearchParams(filters: PostFilters): URLSearchParams {
  const params = new URLSearchParams()
  params.set('_sort', 'id')
  params.set('_order', filters.order ?? 'desc')
  if (filters.category && filters.category !== 'All') params.set('category', filters.category)
  if (filters.q?.trim()) params.set('q', filters.q.trim())
  if (filters.userId) params.set('userId', String(filters.userId))
  if (filters.page) params.set('page', String(filters.page))
  if (filters.pageSize) params.set('pageSize', String(filters.pageSize))
  return params
}

export const postsApi = {
  list(filters: PostFilters = {}): Promise<PageResult<Post>> {
    return http<PageResult<Post>>(`/posts?${toSearchParams(filters).toString()}`)
  },

  async listByIds(ids: number[]): Promise<Post[]> {
    if (ids.length === 0) return []
    const params = new URLSearchParams()
    ids.forEach((id) => params.append('id', String(id)))
    params.set('pageSize', '50')
    const res = await http<PageResult<Post>>(`/posts?${params.toString()}`)
    return res.items
  },

  get(id: number): Promise<Post> {
    return http<Post>(`/posts/${id}`)
  },

  // Author comes from the verified JWT on the server; do not send userId or authorName.
  create(data: NewPost): Promise<Post> {
    return http<Post>('/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...data,
        isClosed: false,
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

  uploadImage(id: number, file: File): Promise<Post> {
    const formData = new FormData()
    formData.append('image', file)
    return http<Post>(`/posts/${id}/image`, {
      method: 'POST',
      body: formData,
    })
  },

  remove(id: number): Promise<void> {
    return http<void>(`/posts/${id}`, { method: 'DELETE' })
  },
}
