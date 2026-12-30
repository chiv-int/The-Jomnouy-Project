import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { postsApi } from '@/api/posts'
import type { PostFilters } from '@/api/posts'
import { commentsApi } from '@/api/comments'
import { pinsApi } from '@/api/pins'
import { reportsApi } from '@/api/reports'
import { usersApi } from '@/api/users'
import type { NewPost, NewReport, Pin, Post, PostComment, UpdatePost, User } from '@/types'

// Data that comes from the server and is shared between pages lives here.
export const usePostsStore = defineStore('posts', () => {
  const posts = ref<Post[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(10)
  const matchingUsers = ref<User[]>([])
  const currentPost = ref<Post | null>(null)
  const comments = ref<PostComment[]>([])
  const myPins = ref<Pin[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))

  // Wraps every request: loading on, clear old error, run, catch errors, loading off.
  async function run(task: () => Promise<void>) {
    loading.value = true
    error.value = null
    try {
      await task()
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Something went wrong'
    } finally {
      loading.value = false
    }
  }

  // Tracks the newest request so older out-of-order responses are discarded.
  let latestPostsRequestId = 0
  let latestDetailRequestId = 0
  let latestPeopleRequestId = 0
  let latestPinsRequestId = 0

  // Home board order: current user's pinned posts first (most recently pinned first by Pin.id),
  // followed by the rest in their normal order. Each post appears once and filters still apply.
  const orderedPosts = computed<Post[]>(() => {
    if (myPins.value.length === 0) return posts.value

    const pinIdByPostId = new Map<number, number>()
    for (const pin of myPins.value) {
      pinIdByPostId.set(pin.postId, pin.id)
    }

    const pinned: Post[] = []
    const unpinned: Post[] = []

    for (const post of posts.value) {
      if (pinIdByPostId.has(post.id)) {
        pinned.push(post)
      } else {
        unpinned.push(post)
      }
    }

    pinned.sort((a, b) => (pinIdByPostId.get(b.id) ?? 0) - (pinIdByPostId.get(a.id) ?? 0))
    return [...pinned, ...unpinned]
  })

  function loadPosts(filters: PostFilters = {}) {
    const requestId = ++latestPostsRequestId
    return run(async () => {
      const result = await postsApi.list(filters)
      if (requestId === latestPostsRequestId) {
        posts.value = result.items
        total.value = result.total
        page.value = result.page
        pageSize.value = result.pageSize
      }
    })
  }

  // Searches users when the header search bar has text (shows up to 5 people).
  async function searchPeople(q: string) {
    const trimmed = q.trim()
    const requestId = ++latestPeopleRequestId
    if (!trimmed) {
      matchingUsers.value = []
      return
    }
    try {
      const results = await usersApi.search(trimmed)
      if (requestId === latestPeopleRequestId) {
        matchingUsers.value = results.slice(0, 5)
      }
    } catch {
      if (requestId === latestPeopleRequestId) {
        matchingUsers.value = []
      }
    }
  }

  function loadPost(id: number) {
    const requestId = ++latestDetailRequestId
    return run(async () => {
      currentPost.value = null
      comments.value = []
      const [post, postComments] = await Promise.all([
        postsApi.get(id),
        commentsApi.listForPost(id),
      ])
      if (requestId === latestDetailRequestId) {
        currentPost.value = post
        comments.value = postComments
      }
    })
  }

  async function loadMyPins(userId: number) {
    const requestId = ++latestPinsRequestId
    myPins.value = []
    try {
      const loaded = await pinsApi.listForUser(userId)
      if (requestId === latestPinsRequestId) {
        myPins.value = loaded
      }
    } catch {
      if (requestId === latestPinsRequestId) {
        myPins.value = []
      }
    }
  }

  function clearMyPins() {
    latestPinsRequestId++
    myPins.value = []
  }

  function isPinned(postId: number): boolean {
    return myPins.value.some((pin) => pin.postId === postId)
  }

  async function togglePin(postId: number): Promise<Pin | null> {
    const existing = myPins.value.find((pin) => pin.postId === postId)
    if (existing) {
      await pinsApi.remove(existing.id)
      myPins.value = myPins.value.filter((pin) => pin.id !== existing.id)
      return null
    }
    const created = await pinsApi.create(postId)
    myPins.value = [...myPins.value, created]
    return created
  }

  function removePinLocal(postId: number) {
    myPins.value = myPins.value.filter((pin) => pin.postId !== postId)
  }

  async function getCommentCount(postId: number): Promise<number> {
    const postComments = await commentsApi.listForPost(postId)
    return postComments.length
  }

  // Errors are not caught here: the form shows them next to the Publish button.
  async function addPost(data: NewPost) {
    const created = await postsApi.create(data)
    posts.value.unshift(created)
    total.value += 1
    return created
  }

  function syncPost(updated: Post) {
    const idx = posts.value.findIndex((p) => p.id === updated.id)
    if (idx !== -1) posts.value[idx] = updated
    if (currentPost.value?.id === updated.id) currentPost.value = updated
  }

  async function refreshPost(id: number) {
    const updated = await postsApi.get(id)
    syncPost(updated)
    return updated
  }

  async function uploadPostImages(id: number, files: File[]) {
    const updated = await postsApi.uploadImages(id, files)
    syncPost(updated)
    return updated
  }

  async function deletePostImage(postId: number, imageId: number) {
    await postsApi.deleteImage(postId, imageId)
    // Remove locally right away so the store matches the server even if a later edit step fails.
    const listPost = posts.value.find((p) => p.id === postId)
    if (listPost) {
      listPost.images = listPost.images.filter((img) => img.id !== imageId)
    }
    if (currentPost.value?.id === postId) {
      currentPost.value = {
        ...currentPost.value,
        images: currentPost.value.images.filter((img) => img.id !== imageId),
      }
    }
  }

  async function updatePost(id: number, data: UpdatePost) {
    const updated = await postsApi.update(id, data)
    syncPost(updated)
    return updated
  }

  async function deletePost(id: number) {
    await postsApi.remove(id)
    posts.value = posts.value.filter((p) => p.id !== id)
    myPins.value = myPins.value.filter((pin) => pin.postId !== id)
    if (currentPost.value?.id === id) currentPost.value = null
  }

  async function addComment(postId: number, content: string, parentId?: number | null) {
    const created = await commentsApi.create({
      postId,
      parentId: parentId ?? null,
      content,
    })
    comments.value.push(created)
    return created
  }

  function syncComment(updated: PostComment) {
    const idx = comments.value.findIndex((c) => c.id === updated.id)
    if (idx !== -1) comments.value[idx] = updated
  }

  async function refreshComment(commentId: number) {
    if (currentPost.value) {
      comments.value = await commentsApi.listForPost(currentPost.value.id)
      const found = comments.value.find((c) => c.id === commentId)
      if (found) return found
    }
    throw new Error('Could not refresh comment.')
  }

  async function uploadCommentImages(commentId: number, files: File[]) {
    const updated = await commentsApi.uploadImages(commentId, files)
    syncComment(updated)
    return updated
  }

  async function deleteCommentImage(commentId: number, imageId: number) {
    await commentsApi.deleteImage(commentId, imageId)
    const target = comments.value.find((c) => c.id === commentId)
    if (target) {
      target.images = target.images.filter((img) => img.id !== imageId)
    }
  }

  async function updateComment(commentId: number, content: string) {
    const updated = await commentsApi.update(commentId, { content })
    syncComment(updated)
    return updated
  }

  async function deleteComment(commentId: number) {
    await commentsApi.remove(commentId)
    // Re-fetch from the server so PostgreSQL's ON DELETE CASCADE is the single source of truth.
    if (currentPost.value) {
      comments.value = await commentsApi.listForPost(currentPost.value.id)
    } else {
      comments.value = comments.value.filter((c) => c.id !== commentId)
    }
  }

  async function submitReport(data: NewReport) {
    return reportsApi.create(data)
  }

  return {
    posts,
    total,
    page,
    pageSize,
    totalPages,
    orderedPosts,
    matchingUsers,
    currentPost,
    comments,
    myPins,
    loading,
    error,
    loadPosts,
    searchPeople,
    loadPost,
    loadMyPins,
    clearMyPins,
    isPinned,
    togglePin,
    removePinLocal,
    getCommentCount,
    addPost,
    refreshPost,
    uploadPostImages,
    deletePostImage,
    updatePost,
    deletePost,
    addComment,
    refreshComment,
    uploadCommentImages,
    deleteCommentImage,
    updateComment,
    deleteComment,
    submitReport,
  }
})
