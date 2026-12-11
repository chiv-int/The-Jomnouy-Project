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

export interface Post {
  id: number
  userId: number
  title: string
  content: string
  category: Category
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
  author: Author
}

export interface NewComment {
  postId: number
  userId: number
  parentId?: number | null
  content: string
}

export interface UpdateComment {
  content: string
}

export type ReportStatus = 'pending' | 'resolved' | 'dismissed'

// A report points at a post OR a comment, so it has two nullable foreign keys.
export interface Report {
  id: number
  reporterId: number
  reason: string
  postId: number | null
  commentId: number | null
  status: ReportStatus
  createdAt: string
}

export interface NewReport {
  reporterId: number
  reason: string
  postId: number | null
  commentId: number | null
}

// A pin links a user to a post they chose to show at the top of their profile.
export interface Pin {
  id: number
  userId: number
  postId: number
}

// UI-ready placeholder for Moderator -> Banned users (backend fields come in M3).
export interface BannedUserRecord {
  id: number
  name: string
  email: string
  reason: string
  reportsCount: number
  bannedAt: string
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
