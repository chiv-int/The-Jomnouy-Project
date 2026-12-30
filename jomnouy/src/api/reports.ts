import { http } from '@/api/http'
import type { NewReport, NotificationItem, PageResult, Report, ReportStatus } from '@/types'

export interface ReportFilters {
  status?: ReportStatus
  page?: number
  pageSize?: number
  sort?: 'id' | 'createdAt' | 'status'
  order?: 'asc' | 'desc'
}

export const reportsApi = {
  list(filters: ReportFilters = {}): Promise<PageResult<Report>> {
    const params = new URLSearchParams({
      _sort: filters.sort ?? 'id',
      _order: filters.order ?? 'desc',
    })
    if (filters.status) params.set('status', filters.status)
    if (filters.page) params.set('page', String(filters.page))
    if (filters.pageSize) params.set('pageSize', String(filters.pageSize))
    return http<PageResult<Report>>(`/reports?${params.toString()}`)
  },

  create(data: NewReport): Promise<Report> {
    const payload =
      data.reason === 'Other' && data.details !== undefined
        ? {
            reason: data.reason,
            details: data.details,
            postId: data.postId,
            commentId: data.commentId,
          }
        : {
            reason: data.reason,
            postId: data.postId,
            commentId: data.commentId,
          }

    return http<Report>('/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },

  updateStatus(id: number, status: ReportStatus): Promise<Report> {
    return http<Report>(`/reports/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
  },

  warn(
    id: number,
    message: string,
  ): Promise<{ report: Report; notification: NotificationItem }> {
    return http<{ report: Report; notification: NotificationItem }>(`/reports/${id}/warn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    })
  },

  remove(id: number): Promise<void> {
    return http<void>(`/reports/${id}`, { method: 'DELETE' })
  },
}
