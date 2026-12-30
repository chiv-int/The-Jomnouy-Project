<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppModal from '@/components/AppModal.vue'
import ModerationNav from '@/components/ModerationNav.vue'
import PaginationControls from '@/components/PaginationControls.vue'
import SkeletonCard from '@/components/SkeletonCard.vue'
import StatePanel from '@/components/StatePanel.vue'
import { useReportsStore } from '@/stores/reports'
import { useSessionStore } from '@/stores/session'
import { formatFullDate, timeAgo } from '@/utils/timeAgo'
import type { Report, ReportStatus } from '@/types'

const store = useReportsStore()
const session = useSessionStore()
const route = useRoute()
const router = useRouter()

const activeTab = ref<ReportStatus>('pending')
const selectedId = ref<number | null>(null)
const actionBusy = ref(false)
const actionError = ref('')
const actionNotice = ref('')

// Local state for the "Warn author" dialog (never stored in Pinia; discarded on Cancel/Escape).
const warnTarget = ref<Report | null>(null)
const warnMessage = ref('')
const warnSubmitted = ref(false)
const warnSending = ref(false)
const warnServerError = ref('')

const warnTrimmedLength = computed(() => warnMessage.value.trim().length)
const warnValidationError = computed(() => {
  const len = warnTrimmedLength.value
  return len >= 5 && len <= 300
    ? ''
    : 'Please write a message between 5 and 300 characters.'
})
const warnDescribedBy = computed(() =>
  warnSubmitted.value && warnValidationError.value
    ? 'warn-message-counter warn-message-error'
    : 'warn-message-counter',
)

function canWarnReport(report: Report): boolean {
  if (report.status !== 'pending') return false
  const target = getTargetInfo(report)
  return target.authorId === null || target.authorId !== session.currentUser?.id
}

function openWarnDialog(report: Report) {
  actionError.value = ''
  actionNotice.value = ''
  warnTarget.value = report
  warnMessage.value = ''
  warnSubmitted.value = false
  warnSending.value = false
  warnServerError.value = ''
}

function closeWarnDialog() {
  if (warnSending.value) return
  warnTarget.value = null
  warnMessage.value = ''
  warnSubmitted.value = false
  warnServerError.value = ''
}

async function submitWarning() {
  if (!warnTarget.value) return
  warnSubmitted.value = true
  warnServerError.value = ''
  if (warnValidationError.value) return

  warnSending.value = true
  try {
    await store.warnAuthor(warnTarget.value.id, warnMessage.value.trim())
    warnTarget.value = null
    warnMessage.value = ''
    warnSubmitted.value = false
    actionNotice.value = 'Warning sent.'
  } catch (e) {
    warnServerError.value = e instanceof Error ? e.message : 'Could not send warning.'
  } finally {
    warnSending.value = false
  }
}

const currentPage = computed(() => {
  const raw = Number(route.query.page)
  return Number.isInteger(raw) && raw >= 1 ? raw : 1
})

function load() {
  actionError.value = ''
  actionNotice.value = ''
  void store.loadReports({
    status: activeTab.value,
    page: currentPage.value,
    pageSize: 10,
  })
}

function selectTab(status: ReportStatus) {
  activeTab.value = status
  if (currentPage.value !== 1) {
    void router.push({ name: 'moderation' })
  } else {
    load()
  }
}

function goToPage(nextPage: number) {
  void router.push({
    name: 'moderation',
    query: nextPage > 1 ? { page: String(nextPage) } : undefined,
  })
}

watch(currentPage, load, { immediate: true })

const filteredReports = computed(() =>
  store.reports.filter((r) => r.status === activeTab.value),
)

// Keep a valid report selected whenever the tab or list changes.
watch(
  filteredReports,
  (list) => {
    if (list.length === 0) {
      selectedId.value = null
    } else if (!list.some((r) => r.id === selectedId.value)) {
      selectedId.value = list[0]!.id
    }
  },
  { immediate: true },
)

const selectedReport = computed<Report | null>(
  () => filteredReports.value.find((r) => r.id === selectedId.value) ?? null,
)

function getReporterInfo(reporterId: number): { displayName: string; username: string | null } {
  const user = store.users.find((u) => u.id === reporterId)
  if (!user) return { displayName: `User #${reporterId}`, username: null }
  return { displayName: user.displayName, username: user.username }
}

function getTargetInfo(report: Report): {
  type: 'Post' | 'Comment'
  preview: string
  body: string
  authorId: number | null
  authorDisplayName: string
  authorUsername: string | null
  postId: number | null
} {
  if (report.postId !== null) {
    const post = store.allPosts.find((p) => p.id === report.postId)
    return {
      type: 'Post',
      preview: post ? post.title : `Post #${report.postId}`,
      body: post ? post.content : 'Content details unavailable.',
      authorId: post ? post.userId : null,
      authorDisplayName: post ? post.author.displayName : 'Unknown author',
      authorUsername: post ? post.author.username : null,
      postId: report.postId,
    }
  }
  const comment = store.allComments.find((c) => c.id === report.commentId)
  return {
    type: 'Comment',
    preview: comment ? comment.content : `Comment #${report.commentId}`,
    body: comment ? comment.content : 'Comment details unavailable.',
    authorId: comment ? comment.userId : null,
    authorDisplayName: comment ? comment.author.displayName : 'Unknown author',
    authorUsername: comment ? comment.author.username : null,
    postId: comment ? comment.postId : null,
  }
}

function formatDate(iso: string): string {
  return timeAgo(iso)
}

async function handleDismiss(report: Report) {
  actionBusy.value = true
  actionError.value = ''
  actionNotice.value = ''
  try {
    await store.setReportStatus(report.id, 'dismissed')
    actionNotice.value = `Report #R-${report.id} marked as dismissed.`
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Could not dismiss report.'
  } finally {
    actionBusy.value = false
  }
}

async function handleDeleteContent(report: Report) {
  actionBusy.value = true
  actionError.value = ''
  actionNotice.value = ''
  try {
    await store.deleteReportedContent(report)
    actionNotice.value = 'Reported content has been deleted.'
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Could not delete reported content.'
  } finally {
    actionBusy.value = false
  }
}

async function handleBanAuthor(report: Report) {
  const target = getTargetInfo(report)
  if (target.authorId === null) {
    actionError.value = 'Could not determine author account.'
    return
  }
  actionBusy.value = true
  actionError.value = ''
  actionNotice.value = ''
  try {
    await store.banUser(target.authorId, report.reason)
    if (report.status === 'pending') {
      await store.setReportStatus(report.id, 'resolved')
    }
    actionNotice.value = `${target.authorDisplayName} has been banned and report resolved.`
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Could not ban author.'
  } finally {
    actionBusy.value = false
  }
}
</script>

<template>
  <div class="mod-layout">
    <ModerationNav />

    <main class="mod-main stack">
      <div class="mod-page-header">
        <div>
          <h1>Pending reports</h1>
          <p class="muted">Review community reports and take action on content or authors.</p>
        </div>
        <span class="muted">Moderator access</span>
      </div>

      <!-- 4 Stat Cards matching wireframe -->
      <div class="mod-stats-grid">
        <div class="box mod-stat-card">
          <span class="mod-stat-label">Pending</span>
          <span class="mod-stat-value is-green">{{ store.pendingCount }}</span>
        </div>
        <div class="box mod-stat-card">
          <span class="mod-stat-label">Resolved</span>
          <span class="mod-stat-value">{{ store.resolvedCount }}</span>
        </div>
        <div class="box mod-stat-card">
          <span class="mod-stat-label">Banned users</span>
          <span class="mod-stat-value">{{ store.bannedTotal }}</span>
        </div>
        <div class="box mod-stat-card">
          <span class="mod-stat-label">Total posts</span>
          <span class="mod-stat-value">{{ store.allPostsTotal }}</span>
        </div>
      </div>

      <!-- Tabs: Pending / Resolved / Dismissed -->
      <div class="mod-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          class="mod-tab"
          :class="{ 'is-active': activeTab === 'pending' }"
          :aria-selected="activeTab === 'pending'"
          @click="selectTab('pending')"
        >
          Pending ({{ store.pendingCount }})
        </button>
        <button
          type="button"
          role="tab"
          class="mod-tab"
          :class="{ 'is-active': activeTab === 'resolved' }"
          :aria-selected="activeTab === 'resolved'"
          @click="selectTab('resolved')"
        >
          Resolved ({{ store.resolvedCount }})
        </button>
        <button
          type="button"
          role="tab"
          class="mod-tab"
          :class="{ 'is-active': activeTab === 'dismissed' }"
          :aria-selected="activeTab === 'dismissed'"
          @click="selectTab('dismissed')"
        >
          Dismissed ({{ store.dismissedCount }})
        </button>
      </div>

      <p v-if="actionNotice" class="inline-success-msg" role="status">{{ actionNotice }}</p>
      <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>

      <!-- Loading state -->
      <template v-if="store.loading">
        <SkeletonCard v-for="n in 2" :key="n" />
      </template>

      <!-- Error state -->
      <StatePanel
        v-else-if="store.error"
        title="Could not load reports"
        :message="store.error"
        action-label="Try again"
        @action="load"
      />

      <!-- Empty state -->
      <StatePanel
        v-else-if="filteredReports.length === 0"
        :title="`No ${activeTab} reports`"
        message="Nothing needs your attention in this tab."
      />

      <!-- Success state: table + right detail panel -->
      <div v-else class="mod-reports-split">
        <div class="mod-reports-left stack">
          <p class="muted">{{ store.reportsTotal }} {{ activeTab }} reports · Newest first</p>

          <div class="box table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Reason</th>
                  <th>Preview</th>
                  <th>Reporter</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="report in filteredReports"
                  :key="report.id"
                  class="mod-clickable-row"
                  :class="{ 'is-selected': selectedReport?.id === report.id }"
                  @click="selectedId = report.id"
                >
                  <td>{{ report.postId !== null ? 'Post' : 'Comment' }}</td>
                  <td class="mod-reason-cell">
                    <div>{{ report.reason }}</div>
                    <p v-if="report.details" class="mod-report-details">{{ report.details }}</p>
                  </td>
                  <td class="mod-preview-cell">{{ getTargetInfo(report).preview }}</td>
                  <td>
                    {{ getReporterInfo(report.reporterId).displayName }}
                    <span
                      v-if="getReporterInfo(report.reporterId).username"
                      class="author-handle"
                    >
                      @{{ getReporterInfo(report.reporterId).username }}
                    </span>
                  </td>
                  <td :title="formatFullDate(report.createdAt)">{{ formatDate(report.createdAt) }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <PaginationControls
            :page="store.reportsPage"
            :total-pages="store.reportsTotalPages"
            :total="store.reportsTotal"
            item-label="reports"
            aria-label="Reports pagination"
            @change="goToPage"
          />
        </div>

        <aside v-if="selectedReport" class="box pad mod-detail-panel stack">
          <div class="mod-detail-head">
            <h2>Report detail</h2>
            <span class="tag">{{ selectedReport.status }}</span>
          </div>

          <p class="muted">
            Report #R-{{ selectedReport.id }} · {{ getTargetInfo(selectedReport).type }}
          </p>

          <div class="mod-target-preview">
            <p class="mod-target-title">{{ getTargetInfo(selectedReport).preview }}</p>
            <p class="muted">{{ getTargetInfo(selectedReport).body }}</p>
            <p class="mod-target-meta">
              By {{ getTargetInfo(selectedReport).authorDisplayName }}
              <span v-if="getTargetInfo(selectedReport).authorUsername" class="author-handle">
                @{{ getTargetInfo(selectedReport).authorUsername }}
              </span>
              · <span :title="formatFullDate(selectedReport.createdAt)">{{ formatDate(selectedReport.createdAt) }}</span>
            </p>
          </div>

          <div class="mod-detail-meta">
            <p><strong>Reason:</strong> {{ selectedReport.reason }}</p>
            <p v-if="selectedReport.details" class="mod-report-details-full">
              {{ selectedReport.details }}
            </p>
            <p>
              <strong>Reported by:</strong>
              {{ getReporterInfo(selectedReport.reporterId).displayName }}
              <span
                v-if="getReporterInfo(selectedReport.reporterId).username"
                class="author-handle"
              >
                @{{ getReporterInfo(selectedReport.reporterId).username }}
              </span>
            </p>
          </div>

          <div class="mod-detail-actions">
            <RouterLink
              v-if="getTargetInfo(selectedReport).postId !== null"
              :to="{ name: 'post-detail', params: { id: getTargetInfo(selectedReport).postId! } }"
              class="btn btn-sm"
            >
              Open in feed
            </RouterLink>
            <button
              type="button"
              class="btn btn-sm btn-danger"
              :disabled="actionBusy"
              @click="handleDeleteContent(selectedReport)"
            >
              Delete content
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :disabled="actionBusy"
              @click="handleBanAuthor(selectedReport)"
            >
              Ban author
            </button>
            <button
              v-if="canWarnReport(selectedReport)"
              type="button"
              class="btn btn-sm"
              :disabled="actionBusy"
              @click="openWarnDialog(selectedReport)"
            >
              Warn author
            </button>
            <button
              v-if="selectedReport.status === 'pending'"
              type="button"
              class="btn btn-sm btn-subtle"
              :disabled="actionBusy"
              @click="handleDismiss(selectedReport)"
            >
              Dismiss
            </button>
          </div>
        </aside>
      </div>

      <AppModal
        :open="warnTarget !== null"
        title="Warn author"
        title-id="warn-author-modal-title"
        :busy="warnSending"
        @close="closeWarnDialog"
      >
        <form class="stack" novalidate @submit.prevent="submitWarning">
          <div class="report-details-field stack">
            <label for="warn-author-message" class="report-details-label">
              Message to the author
            </label>
            <textarea
              id="warn-author-message"
              v-model="warnMessage"
              rows="4"
              placeholder="Explain which rule was broken (5 to 300 characters)"
              :disabled="warnSending"
              :aria-describedby="warnDescribedBy"
              :aria-invalid="warnSubmitted && Boolean(warnValidationError)"
            ></textarea>
            <span id="warn-message-counter" class="field-hint report-details-counter">
              {{ warnTrimmedLength }} / 300 characters
            </span>
            <p
              v-if="warnSubmitted && warnValidationError"
              id="warn-message-error"
              class="error"
            >
              {{ warnValidationError }}
            </p>
          </div>

          <p v-if="warnServerError" class="error" role="alert">{{ warnServerError }}</p>

          <div class="row end modal-actions">
            <button
              type="button"
              class="btn"
              :disabled="warnSending"
              @click="closeWarnDialog"
            >
              Cancel
            </button>
            <button type="submit" class="btn btn-primary" :disabled="warnSending">
              {{ warnSending ? 'Sending...' : 'Send warning' }}
            </button>
          </div>
        </form>
      </AppModal>
    </main>
  </div>
</template>
