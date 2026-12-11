import { computed } from 'vue'
import type { Ref } from 'vue'
import type { PostComment } from '@/types'

export interface ThreadedComment {
  comment: PostComment
  depth: number
  replyToUsername: string | null
}

// Turns a flat comments list into a depth-first ordered list of { comment, depth, replyToUsername }
// so the template can render the whole thread with a single v-for (no recursive component).
export function useCommentThread(comments: Ref<PostComment[]>) {
  return computed<ThreadedComment[]>(() => {
    const byId = new Map<number, PostComment>()
    for (const c of comments.value) {
      byId.set(c.id, c)
    }

    const childrenByParent = new Map<number | null, PostComment[]>()
    for (const c of comments.value) {
      // Treat a comment whose parent is missing as a top-level comment so nothing is lost.
      const parentKey = c.parentId !== null && byId.has(c.parentId) ? c.parentId : null
      const bucket = childrenByParent.get(parentKey)
      if (bucket) {
        bucket.push(c)
      } else {
        childrenByParent.set(parentKey, [c])
      }
    }

    const ordered: ThreadedComment[] = []
    const visited = new Set<number>()

    function walk(parentId: number | null, depth: number) {
      const children = childrenByParent.get(parentId)
      if (!children) return

      for (const comment of children) {
        if (visited.has(comment.id)) continue
        visited.add(comment.id)

        const parent = comment.parentId !== null ? byId.get(comment.parentId) : undefined
        ordered.push({
          comment,
          depth,
          replyToUsername: parent ? parent.author.username : null,
        })

        walk(comment.id, depth + 1)
      }
    }

    walk(null, 0)
    return ordered
  })
}
