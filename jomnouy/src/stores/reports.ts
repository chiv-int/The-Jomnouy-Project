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
  const allPosts = ref<Post[]>([])
  const allComments = ref<PostComment[]>([])
  const users = ref<User[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  // UI-ready placeholders until M3 adds auth/ban fields and announcements table.
  const bannedUsers = ref<BannedUserRecord[]>([
    {
      id: 101,
      name: 'Sovan Heng',
      email: 'sovan.h@email.com',
      reason: 'Repeated spam links',
      reportsCount: 6,
      bannedAt: '2026-10-22T09:00:00.000Z',
    },
    {
      id: 102,
      name: 'Maly Touch',
      email: 'maly.t@email.com',
      reason: 'Harassment in comments',
      reportsCount: 4,
      bannedAt: '2026-10-24T14:30:00.000Z',
    },
  ])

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

  let nextBannedId = 200
  let nextAnnouncementId = 10

  const activePinnedAnnouncement = computed<Announcement | null>(
    () => announcements.value.find((a) => a.isPinned) ?? announcements.value[0] ?? null,
  )

  const pendingCount = computed(
    () => reports.value.filter((r) => r.status === 'pending').length,
  )
  const resolvedCount = computed(
    () => reports.value.filter((r) => r.status === 'resolved').length,
  )
  const dismissedCount = computed(
    () => reports.value.filter((r) => r.status === 'dismissed').length,
  )

  async function loadReports() {
    loading.value = true
    error.value = null
    try {
      const [loadedReports, loadedPosts, loadedComments, loadedUsers] = await Promise.all([
        reportsApi.list(),
        postsApi.list(),
        commentsApi.listAll(),
        usersApi.list(),
      ])
      reports.value = loadedReports
      allPosts.value = loadedPosts
      allComments.value = loadedComments
      users.value = loadedUsers
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Something went wrong'
    } finally {
      loading.value = false
    }
  }

  async function setReportStatus(reportId: number, status: ReportStatus) {
    const updated = await reportsApi.updateStatus(reportId, status)
    const idx = reports.value.findIndex((r) => r.id === reportId)
    if (idx !== -1) reports.value[idx] = updated
    return updated
  }

  async function deleteReportedContent(report: Report) {
    if (report.postId !== null) {
      await postsApi.remove(report.postId)
      allPosts.value = allPosts.value.filter((p) => p.id !== report.postId)
      allComments.value = allComments.value.filter((c) => c.postId !== report.postId)
      // Deleting a post cascades its reports in PostgreSQL, so reload fresh state.
      await loadReports()
      return
    }
    if (report.commentId !== null) {
      await commentsApi.remove(report.commentId)
      allComments.value = allComments.value.filter((c) => c.id !== report.commentId)
      await loadReports()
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

  // UI-only placeholder actions until M3 adds user ban endpoints.
  function banUser(name: string, reason: string) {
    const alreadyBanned = bannedUsers.value.some(
      (u) => u.name.toLowerCase() === name.toLowerCase(),
    )
    if (alreadyBanned) return
    bannedUsers.value.unshift({
      id: ++nextBannedId,
      name,
      email: `${name.toLowerCase().replace(/\s+/g, '.')}@jomnouy.local`,
      reason: reason || 'Violated community rules',
      reportsCount: 1,
      bannedAt: new Date().toISOString(),
    })
  }

  function unbanUser(id: number) {
    bannedUsers.value = bannedUsers.value.filter((u) => u.id !== id)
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
    allPosts,
    allComments,
    users,
    bannedUsers,
    announcements,
    activePinnedAnnouncement,
    pendingCount,
    resolvedCount,
    dismissedCount,
    loading,
    error,
    loadReports,
    setReportStatus,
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
