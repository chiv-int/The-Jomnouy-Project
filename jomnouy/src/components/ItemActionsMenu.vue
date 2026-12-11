<script setup lang="ts">
import { nextTick, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useOpenMenu } from '@/composables/useOpenMenu'

const props = defineProps<{
  menuId: string
  isOwner: boolean
  isModerator: boolean
  label?: string
  showPinOption?: boolean
  isPinned?: boolean
  pinBusy?: boolean
}>()

const emit = defineEmits<{
  togglePin: []
  edit: []
  delete: []
  report: []
}>()

const route = useRoute()
const { isOpen, toggle, close } = useOpenMenu(() => props.menuId)

const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const menuStyle = ref<Record<string, string>>({})

function updateMenuPosition() {
  const trigger = triggerRef.value
  if (!trigger) return

  const rect = trigger.getBoundingClientRect()
  const menuHeight = menuRef.value?.offsetHeight ?? 140
  const gap = 6
  const spaceBelow = window.innerHeight - rect.bottom
  const openUpward = spaceBelow < menuHeight + gap && rect.top > menuHeight + gap

  const top = openUpward ? rect.top - menuHeight - gap : rect.bottom + gap
  const right = Math.max(8, window.innerWidth - rect.right)

  menuStyle.value = {
    top: `${Math.max(8, top)}px`,
    right: `${right}px`,
  }
}

function onDocumentClick(event: MouseEvent) {
  const target = event.target
  if (!(target instanceof Node)) return
  if (rootRef.value?.contains(target) || menuRef.value?.contains(target)) return
  close()
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    triggerRef.value?.focus()
  }
}

function onScroll() {
  close()
}

function onResize() {
  updateMenuPosition()
}

function addListeners() {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onDocumentKeydown)
  window.addEventListener('scroll', onScroll, true)
  window.addEventListener('resize', onResize)
}

function removeListeners() {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onDocumentKeydown)
  window.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', onResize)
}

// Only attach global listeners while THIS menu is open; remove them when it closes.
watch(isOpen, async (open) => {
  if (open) {
    addListeners()
    await nextTick()
    updateMenuPosition()
  } else {
    removeListeners()
  }
})

// Close if the user navigates to another route.
watch(
  () => route.fullPath,
  () => {
    close()
  },
)

onUnmounted(() => {
  removeListeners()
  close()
})

function choose(action: 'togglePin' | 'edit' | 'delete' | 'report') {
  close()
  // Return focus to the "..." button first so any opened modal restores focus here when it closes.
  triggerRef.value?.focus()
  if (action === 'togglePin') emit('togglePin')
  if (action === 'edit') emit('edit')
  if (action === 'delete') emit('delete')
  if (action === 'report') emit('report')
}
</script>

<template>
  <div ref="rootRef" class="owner-menu-container">
    <button
      ref="triggerRef"
      type="button"
      class="btn-three-dots"
      :aria-label="label ?? 'More options'"
      aria-haspopup="menu"
      :aria-expanded="isOpen"
      @click="toggle"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="12" r="2" />
        <circle cx="12" cy="12" r="2" />
        <circle cx="19" cy="12" r="2" />
      </svg>
    </button>

    <Teleport to="body">
      <div
        v-if="isOpen"
        ref="menuRef"
        class="owner-dropdown-menu"
        :style="menuStyle"
        role="menu"
      >
        <!-- Posts only: Pin / Unpin at the top of the menu (hidden on someone else's profile) -->
        <button
          v-if="showPinOption"
          type="button"
          class="owner-menu-item"
          role="menuitem"
          :disabled="pinBusy"
          @click="choose('togglePin')"
        >
          {{ isPinned ? 'Unpin' : 'Pin to my board' }}
        </button>

        <!-- Own content: Edit and Delete -->
        <template v-if="isOwner">
          <button
            type="button"
            class="owner-menu-item btn-menu-edit"
            role="menuitem"
            @click="choose('edit')"
          >
            Edit
          </button>
          <button
            type="button"
            class="owner-menu-item btn-menu-delete"
            role="menuitem"
            @click="choose('delete')"
          >
            Delete
          </button>
        </template>

        <!-- Someone else's content: Report (plus Delete for moderators, never Edit) -->
        <template v-else>
          <button
            type="button"
            class="owner-menu-item"
            role="menuitem"
            @click="choose('report')"
          >
            Report
          </button>
          <button
            v-if="isModerator"
            type="button"
            class="owner-menu-item btn-menu-delete"
            role="menuitem"
            @click="choose('delete')"
          >
            Delete
          </button>
        </template>
      </div>
    </Teleport>
  </div>
</template>
