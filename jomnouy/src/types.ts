export type Category = 'Question' | 'Help' | 'Rent' | 'Sell'

export const CATEGORIES: Category[] = ['Question', 'Help', 'Rent', 'Sell']

export type Role = 'member' | 'moderator'

// Embedded author summary returned by the API on every Post and Comment.
export interface Author {
  id: number
  username: string
  displayName: string
}

export interface User {
  id: number
  username: string
  displayName: string
  role: Role
}

// Private account settings returned only by GET/PATCH /users/me (never exposed on public pages).
export interface UserMe extends User {
  phone: string | null
}

export interface UpdateMeInput {
  displayName?: string
  username?: string
  phone?: string | null
}

export interface ChangePasswordInput {
  currentPassword: string
  newPassword: string
}

export interface LoginInput {
  email: string
  password: string
}

export interface RegisterInput {
  email: string
  username: string
  displayName: string
  password: string
}

export interface PageResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface PostImage {
  id: number
  url: string
}

export interface Post {
  id: number
  userId: number
  title: string
  content: string
  category: Category
  images: PostImage[]
  isClosed: boolean
  createdAt: string
  author: Author
}

// What the Create post form sends. The server adds id, author and date.
export type NewPost = Pick<Post, 'title' | 'content' | 'category'>

// Fields allowed by PATCH /posts/:id in the API contract.
export type UpdatePost = Partial<Pick<Post, 'title' | 'content' | 'category' | 'isClosed'>>

export interface PostComment {
  id: number
  postId: number
  userId: number
  parentId: number | null
  content: string
  images: PostImage[]
  author: Author
}

export interface NewComment {
  postId: number
  parentId?: number | null
  content: string
}

export interface UpdateComment {
  content: string
}

export type ReportStatus = 'pending' | 'resolved' | 'dismissed'

export type ReportReason = 'Spam' | 'AI-generated' | 'Other'

export const REPORT_REASON_OPTIONS: ReadonlyArray<{ value: ReportReason; label: string }> = [
  { value: 'Spam', label: 'Spam' },
  { value: 'AI-generated', label: 'AI-generated content' },
  { value: 'Other', label: 'Other' },
]

// A report points at a post OR a comment, so it has two nullable foreign keys.
export interface Report {
  id: number
  reporterId: number
  reason: string
  details: string | null
  postId: number | null
  commentId: number | null
  status: ReportStatus
  createdAt: string
}

export interface NewReport {
  reason: ReportReason
  details?: string
  postId: number | null
  commentId: number | null
}

// A pin links a user to a post they chose to show at the top of their profile.
export interface Pin {
  id: number
  userId: number
  postId: number
}

export type NotificationType = 'COMMENT_ON_POST' | 'REPLY_TO_COMMENT' | 'WARNING'

export interface NotificationActor {
  id: number
  username: string
  displayName: string
}

export interface NotificationPostRef {
  id: number
  title: string
}

export interface NotificationCommentRef {
  id: number
  content: string
}

export interface NotificationItem {
  id: number
  type: NotificationType
  message: string | null
  readAt: string | null
  createdAt: string
  actor: NotificationActor | null
  post: NotificationPostRef | null
  comment: NotificationCommentRef | null
}

export interface NotificationsPage extends PageResult<NotificationItem> {
  unreadCount: number
}

// Moderator-only banned user record returned by GET /users/banned.
export interface BannedUserRecord {
  id: number
  username: string
  displayName: string
  role: Role
  banReason: string | null
  bannedAt: string | null
}

// UI-ready placeholder for Moderator -> Announcements (nice-to-have / post-M2).
export interface Announcement {
  id: number
  title: string
  message: string
  isPinned: boolean
  authorName: string
  createdAt: string
}
