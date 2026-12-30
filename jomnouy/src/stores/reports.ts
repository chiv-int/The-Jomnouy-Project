import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { reportsApi } from '@/api/reports'
import { postsApi } from '@/api/posts'
import { commentsApi } from '@/api/comments'
import { usersApi } from '@/api/users'
import type {
  Announcement,
  BannedUserRecord,
  Post,
  PostComment,
  Report,
  ReportStatus,
  User,
} from '@/types'

export const useReportsStore = defineStore('reports', () => {
  const reports = ref<Report[]>([])
  const reportsTotal = ref(0)
  const reportsPage = ref(1)
  const reportsPageSize = ref(10)

  const pendingTotal = ref(0)
  const resolvedTotal = ref(0)
  const dismissedTotal = ref(0)

  const allPosts = ref<Post[]>([])
  const allPostsTotal = ref(0)
  const allComments = ref<PostComment[]>([])
  const users = ref<User[]>([])

  const bannedUsers = ref<BannedUserRecord[]>([])
  const bannedTotal = ref(0)
  const bannedPage = ref(1)
  const bannedPageSize = ref(10)

  const loading = ref(false)
  const error = ref<string | null>(null)

  let latestReportsRequestId = 0
  let latestBannedRequestId = 0

  const reportsTotalPages = computed(() =>
    Math.max(1, Math.ceil(reportsTotal.value / reportsPageSize.value)),
  )
  const bannedTotalPages = computed(() =>
    Math.max(1, Math.ceil(bannedTotal.value / bannedPageSize.value)),
  )

  const announcements = ref<Announcement[]>([
    {
      id: 1,
      title: 'Reminder: keep exchanges safe',
      message:
        'Meet in a public place, check items before paying, and never send money in advance. Report anything suspicious using the Report button.',
      isPinned: true,
      authorName: 'Moderator',
      createdAt: '2026-10-26T08:00:00.000Z',
    },
    {
      id: 2,
      title: 'Posting rules update',
      message:
        'Please pick the right category (Question, Help, Rent, or Sell) and close Help requests once you find support.',
      isPinned: false,
      authorName: 'Moderator',
      createdAt: '2026-10-20T08:00:00.000Z',
    },
  ])

  let nextAnnouncementId = 10

  const activePinnedAnnouncement = computed<Announcement | null>(
    () => announcements.value.find((a) => a.isPinned) ?? announcements.value[0] ?? null,
  )

  const pendingCount = computed(() => pendingTotal.value)
  const resolvedCount = computed(() => resolvedTotal.value)
  const dismissedCount = computed(() => dismissedTotal.value)

  async function loadReports(options: {
    status?: ReportStatus
    page?: number
    pageSize?: number
  } = {}) {
    const requestId = ++latestReportsRequestId
    loading.value = true
    error.value = null
    try {
      const [
        loadedReportsPage,
        pendingPage,
        resolvedPage,
        dismissedPage,
        loadedPostsPage,
        loadedComments,
        loadedUsersPage,
        loadedBannedPage,
      ] = await Promise.all([
        reportsApi.list({
          status: options.status,
          page: options.page ?? 1,
          pageSize: options.pageSize ?? 10,
        }),
        reportsApi.list({ status: 'pending', pageSize: 1 }),
        reportsApi.list({ status: 'resolved', pageSize: 1 }),
        reportsApi.list({ status: 'dismissed', pageSize: 1 }),
        postsApi.list({ pageSize: 50 }),
        commentsApi.listAll(),
        usersApi.list({ pageSize: 50 }),
        usersApi.listBanned({ pageSize: 1 }),
      ])
      if (requestId !== latestReportsRequestId) return

      reports.value = loadedReportsPage.items
      reportsTotal.value = loadedReportsPage.total
      reportsPage.value = loadedReportsPage.page
      reportsPageSize.value = loadedReportsPage.pageSize

      pendingTotal.value = pendingPage.total
      resolvedTotal.value = resolvedPage.total
      dismissedTotal.value = dismissedPage.total

      allPosts.value = loadedPostsPage.items
      allPostsTotal.value = loadedPostsPage.total
      allComments.value = loadedComments
      users.value = loadedUsersPage.items
      bannedTotal.value = loadedBannedPage.total
    } catch (e) {
      if (requestId === latestReportsRequestId) {
        error.value = e instanceof Error ? e.message : 'Something went wrong'
      }
    } finally {
      if (requestId === latestReportsRequestId) {
        loading.value = false
      }
    }
  }

  async function setReportStatus(reportId: number, status: ReportStatus) {
    const updated = await reportsApi.updateStatus(reportId, status)
    applyReportUpdate(reportId, updated)
    return updated
  }

  function applyReportUpdate(reportId: number, updated: Report) {
    const previous = reports.value.find((r) => r.id === reportId)
    if (previous && previous.status !== updated.status) {
      if (previous.status === 'pending') pendingTotal.value = Math.max(0, pendingTotal.value - 1)
      if (previous.status === 'resolved') resolvedTotal.value = Math.max(0, resolvedTotal.value - 1)
      if (previous.status === 'dismissed') dismissedTotal.value = Math.max(0, dismissedTotal.value - 1)
      if (updated.status === 'pending') pendingTotal.value += 1
      if (updated.status === 'resolved') resolvedTotal.value += 1
      if (updated.status === 'dismissed') dismissedTotal.value += 1
      reportsTotal.value = Math.max(0, reportsTotal.value - 1)
    }
    const idx = reports.value.findIndex((r) => r.id === reportId)
    if (idx !== -1) reports.value[idx] = updated
  }

  async function warnAuthor(reportId: number, message: string) {
    const result = await reportsApi.warn(reportId, message)
    applyReportUpdate(reportId, result.report)
    return result
  }

  async function deleteReportedContent(report: Report) {
    if (report.postId !== null) {
      await postsApi.remove(report.postId)
      await loadReports({ page: reportsPage.value, pageSize: reportsPageSize.value })
      return
    }
    if (report.commentId !== null) {
      await commentsApi.remove(report.commentId)
      await loadReports({ page: reportsPage.value, pageSize: reportsPageSize.value })
    }
  }

  async function deletePost(postId: number) {
    await postsApi.remove(postId)
    allPosts.value = allPosts.value.filter((p) => p.id !== postId)
    allComments.value = allComments.value.filter((c) => c.postId !== postId)
    reports.value = reports.value.filter((r) => r.postId !== postId)
  }

  async function deleteComment(commentId: number) {
    await commentsApi.remove(commentId)
    allComments.value = allComments.value.filter((c) => c.id !== commentId)
    reports.value = reports.value.filter((r) => r.commentId !== commentId)
  }

  async function loadBannedUsers(options: { page?: number; pageSize?: number } = {}) {
    const requestId = ++latestBannedRequestId
    loading.value = true
    error.value = null
    try {
      const result = await usersApi.listBanned({
        page: options.page ?? 1,
        pageSize: options.pageSize ?? 10,
      })
      if (requestId !== latestBannedRequestId) return

      bannedUsers.value = result.items
      bannedTotal.value = result.total
      bannedPage.value = result.page
      bannedPageSize.value = result.pageSize
    } catch (e) {
      if (requestId === latestBannedRequestId) {
        error.value = e instanceof Error ? e.message : 'Could not load banned users.'
      }
    } finally {
      if (requestId === latestBannedRequestId) {
        loading.value = false
      }
    }
  }

  async function banUser(userId: number, reason: string) {
    const banned = await usersApi.ban(userId, reason)
    if (!bannedUsers.value.some((u) => u.id === banned.id)) {
      bannedUsers.value.unshift(banned)
      bannedTotal.value += 1
    }
    return banned
  }

  async function unbanUser(id: number) {
    await usersApi.unban(id)
    bannedUsers.value = bannedUsers.value.filter((u) => u.id !== id)
    bannedTotal.value = Math.max(0, bannedTotal.value - 1)
  }

  // UI-only placeholder actions for announcements (nice-to-have).
  function saveAnnouncement(payload: {
    id?: number
    title: string
    message: string
    isPinned: boolean
  }) {
    if (payload.isPinned) {
      announcements.value = announcements.value.map((a) => ({ ...a, isPinned: false }))
    }

    if (payload.id) {
      const idx = announcements.value.findIndex((a) => a.id === payload.id)
      if (idx !== -1) {
        const current = announcements.value[idx]!
        announcements.value[idx] = {
          ...current,
          title: payload.title,
          message: payload.message,
          isPinned: payload.isPinned,
        }
        return
      }
    }

    announcements.value.unshift({
      id: ++nextAnnouncementId,
      title: payload.title,
      message: payload.message,
      isPinned: payload.isPinned,
      authorName: 'Moderator',
      createdAt: new Date().toISOString(),
    })
  }

  function togglePinAnnouncement(id: number) {
    const target = announcements.value.find((a) => a.id === id)
    if (!target) return
    const nextPinned = !target.isPinned
    announcements.value = announcements.value.map((a) => ({
      ...a,
      isPinned: a.id === id ? nextPinned : nextPinned ? false : a.isPinned,
    }))
  }

  function deleteAnnouncement(id: number) {
    announcements.value = announcements.value.filter((a) => a.id !== id)
  }

  return {
    reports,
    reportsTotal,
    reportsPage,
    reportsPageSize,
    reportsTotalPages,
    allPosts,
    allPostsTotal,
    allComments,
    users,
    bannedUsers,
    bannedTotal,
    bannedPage,
    bannedPageSize,
    bannedTotalPages,
    announcements,
    activePinnedAnnouncement,
    pendingCount,
    resolvedCount,
    dismissedCount,
    loading,
    error,
    loadReports,
    loadBannedUsers,
    setReportStatus,
    warnAuthor,
    deleteReportedContent,
    deletePost,
    deleteComment,
    banUser,
    unbanUser,
    saveAnnouncement,
    togglePinAnnouncement,
    deleteAnnouncement,
  }
})
