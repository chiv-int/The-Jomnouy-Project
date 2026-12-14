import { http } from '@/api/http'
import type { NewReport, Report, ReportStatus } from '@/types'

export const reportsApi = {
  list(status?: ReportStatus): Promise<Report[]> {
    const params = new URLSearchParams({ _sort: 'id', _order: 'desc' })
    if (status) params.set('status', status)
    return http<Report[]>(`/reports?${params.toString()}`)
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

  remove(id: number): Promise<void> {
    return http<void>(`/reports/${id}`, { method: 'DELETE' })
  },
}
