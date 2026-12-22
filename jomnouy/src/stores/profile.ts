import { ref } from 'vue'
import { defineStore } from 'pinia'
import { usersApi } from '@/api/users'
import { pinsApi } from '@/api/pins'
import { postsApi } from '@/api/posts'
import { commentsApi } from '@/api/comments'
import type { Pin, Post, User } from '@/types'

// The profile page being viewed (mine or someone else's).
// It has its own store so it does not overwrite the home feed's posts list.
export const useProfileStore = defineStore('profile', () => {
  const user = ref<User | null>(null)
  const pins = ref<Pin[]>([])
  const pinnedPosts = ref<Post[]>([])
  const posts = ref<Post[]>([])
  const commentCount = ref(0)
  const loading = ref(false)
  const error = ref<string | null>(null)

  let latestProfileRequestId = 0

  async function loadProfile(userId: number) {
    const requestId = ++latestProfileRequestId
    loading.value = true
    error.value = null
    user.value = null
    try {
      const [profileUser, userPins, userPostsPage, allComments] = await Promise.all([
        usersApi.get(userId),
        pinsApi.listForUser(userId),
        postsApi.list({ userId, pageSize: 50 }),
        commentsApi.listAll(),
      ])
      const loadedPinnedPosts = await postsApi.listByIds(userPins.map((pin) => pin.postId))

      // Order pinned posts most recently pinned first (highest Pin.id first).
      const pinIdByPostId = new Map<number, number>(userPins.map((pin) => [pin.postId, pin.id]))
      loadedPinnedPosts.sort(
        (a, b) => (pinIdByPostId.get(b.id) ?? 0) - (pinIdByPostId.get(a.id) ?? 0),
      )

      if (requestId === latestProfileRequestId) {
        user.value = profileUser
        pins.value = userPins
        posts.value = userPostsPage.items
        pinnedPosts.value = loadedPinnedPosts
        commentCount.value = allComments.filter((c) => c.userId === userId).length
      }
    } catch (e) {
      if (requestId === latestProfileRequestId) {
        error.value = e instanceof Error ? e.message : 'Something went wrong'
      }
    } finally {
      if (requestId === latestProfileRequestId) {
        loading.value = false
      }
    }
  }

  async function unpinPost(postId: number) {
    const pin = pins.value.find((p) => p.postId === postId)
    if (!pin) return
    await pinsApi.remove(pin.id)
    pins.value = pins.value.filter((p) => p.id !== pin.id)
    pinnedPosts.value = pinnedPosts.value.filter((p) => p.id !== postId)
  }

  // Keep own profile's Pinned posts list updated when pinning/unpinning from "My posts".
  function applyPinChange(post: Post, createdPin: Pin | null) {
    if (createdPin) {
      pins.value = [...pins.value, createdPin]
      pinnedPosts.value = [post, ...pinnedPosts.value.filter((p) => p.id !== post.id)]
    } else {
      pins.value = pins.value.filter((p) => p.postId !== post.id)
      pinnedPosts.value = pinnedPosts.value.filter((p) => p.id !== post.id)
    }
  }

  // Keep profile lists in sync when a post is edited or deleted from a card on this page.
  function applyPostUpdate(updated: Post) {
    posts.value = posts.value.map((p) => (p.id === updated.id ? updated : p))
    pinnedPosts.value = pinnedPosts.value.map((p) => (p.id === updated.id ? updated : p))
  }

  function applyPostDelete(postId: number) {
    posts.value = posts.value.filter((p) => p.id !== postId)
    pinnedPosts.value = pinnedPosts.value.filter((p) => p.id !== postId)
    pins.value = pins.value.filter((pin) => pin.postId !== postId)
  }

  return {
    user,
    pins,
    pinnedPosts,
    posts,
    commentCount,
    loading,
    error,
    loadProfile,
    unpinPost,
    applyPinChange,
    applyPostUpdate,
    applyPostDelete,
  }
})
