<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import PostCard from '@/components/PostCard.vue'
import SkeletonCard from '@/components/SkeletonCard.vue'
import StatePanel from '@/components/StatePanel.vue'
import { useProfileStore } from '@/stores/profile'
import { usePostsStore } from '@/stores/posts'
import { useSessionStore } from '@/stores/session'
import type { Pin, Post } from '@/types'

const store = useProfileStore()
const postsStore = usePostsStore()
const session = useSessionStore()
const { currentUser } = storeToRefs(session)
const route = useRoute()

const unpinError = ref('')

// /users/2 gives id = 2. The same page shows my profile or someone else's.
const id = computed(() => Number(route.params.id))
const isMine = computed(() => currentUser.value !== null && id.value === currentUser.value.id)

function load() {
  unpinError.value = ''
  void store.loadProfile(id.value)
}

watch(
  () => currentUser.value?.id ?? null,
  (userId) => {
    if (userId !== null) {
      void postsStore.loadMyPins(userId)
    } else {
      postsStore.clearMyPins()
    }
  },
  { immediate: true },
)

async function handleUnpin(postId: number) {
  unpinError.value = ''
  try {
    await store.unpinPost(postId)
    postsStore.removePinLocal(postId)
  } catch (e) {
    unpinError.value = e instanceof Error ? e.message : 'Could not unpin post.'
  }
}

function handleOwnPinToggled(post: Post, pin: Pin | null) {
  if (isMine.value) {
    store.applyPinChange(post, pin)
  }
}

watch(id, load, { immediate: true })
</script>

<template>
  <div class="page narrow stack">
    <h1>{{ isMine ? 'My profile' : 'Member profile' }}</h1>

    <template v-if="store.loading">
      <SkeletonCard v-for="n in 2" :key="n" />
    </template>

    <StatePanel
      v-else-if="store.error"
      title="Could not load this profile"
      :message="store.error"
      action-label="Try again"
      @action="load"
    />

    <template v-else-if="store.user">
      <section class="box pad profile-summary-card">
        <div class="row profile-head">
          <div class="avatar big-avatar">{{ store.user.displayName.charAt(0) }}</div>
          <div>
            <h2 class="profile-name">{{ store.user.displayName }}</h2>
            <p class="author-handle profile-handle">@{{ store.user.username }}</p>
            <p class="muted">{{ isMine ? 'This is your profile' : 'Community member' }}</p>
          </div>
        </div>

        <div class="profile-stats">
          <div class="profile-stat">
            <span class="profile-stat-value">{{ store.posts.length }}</span>
            <span class="profile-stat-label">Posts</span>
          </div>
          <div class="profile-stat">
            <span class="profile-stat-value">{{ store.commentCount }}</span>
            <span class="profile-stat-label">Comments</span>
          </div>
          <div class="profile-stat">
            <span class="profile-stat-value">{{ store.pinnedPosts.length }}</span>
            <span class="profile-stat-label">Pinned</span>
          </div>
        </div>
      </section>

      <div class="section-header-row">
        <div>
          <h2>Pinned posts</h2>
          <p class="muted">
            {{ isMine ? "Posts you've pinned for easy access." : 'Posts pinned by this member.' }}
          </p>
        </div>
        <span class="muted">{{ store.pinnedPosts.length }} pinned</span>
      </div>

      <p v-if="unpinError" class="error" role="alert">{{ unpinError }}</p>

      <StatePanel
        v-if="store.pinnedPosts.length === 0"
        title="No pinned posts"
        :message="isMine ? 'Pin a post to show it here.' : 'This member has not pinned any posts.'"
      />
      <div v-else class="stack">
        <!-- Own profile: Unpin button shown; someone else's profile: read-only (no Pin buttons) -->
        <PostCard
          v-for="post in store.pinnedPosts"
          :key="post.id"
          :post="post"
          :show-unpin="isMine"
          :hide-pin="!isMine"
          menu-id-prefix="pinned-post"
          @unpin="handleUnpin"
          @updated="store.applyPostUpdate"
          @deleted="store.applyPostDelete"
        />
      </div>

      <div class="section-header-row">
        <h2>{{ isMine ? 'My posts' : 'Posts' }}</h2>
        <span class="muted">{{ store.posts.length }} posts · Newest first</span>
      </div>

      <StatePanel
        v-if="store.posts.length === 0"
        title="No posts yet"
        message="Posts will appear here."
      />
      <div v-else class="stack">
        <!-- Own profile: Pin/Unpin toggle works; someone else's profile: no Pin buttons on any card -->
        <PostCard
          v-for="post in store.posts"
          :key="post.id"
          :post="post"
          :hide-pin="!isMine"
          @pin-toggled="handleOwnPinToggled"
          @updated="store.applyPostUpdate"
          @deleted="store.applyPostDelete"
        />
      </div>
    </template>
  </div>
</template>
