import { http } from '@/api/http'
import type { NotificationItem, NotificationsPage } from '@/types'

export const notificationsApi = {
  list(params: { page?: number; pageSize?: number } = {}): Promise<NotificationsPage> {
    const query = new URLSearchParams()
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.pageSize !== undefined) query.set('pageSize', String(params.pageSize))
    const qs = query.toString()
    return http<NotificationsPage>(qs ? `/notifications?${qs}` : '/notifications')
  },

  unreadCount(): Promise<{ count: number }> {
    return http<{ count: number }>('/notifications/unread-count')
  },

  markRead(id: number): Promise<NotificationItem> {
    return http<NotificationItem>(`/notifications/${id}/read`, { method: 'PATCH' })
  },

  markAllRead(): Promise<void> {
    return http<void>('/notifications/read-all', { method: 'PATCH' })
  },

  remove(id: number): Promise<void> {
    return http<void>(`/notifications/${id}`, { method: 'DELETE' })
  },
}
