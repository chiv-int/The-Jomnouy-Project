<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useOpenMenu } from '@/composables/useOpenMenu'

type MenuAction = 'togglePin' | 'edit' | 'delete' | 'report'

interface MenuItem {
  action: MenuAction
  label: string
  tone?: 'edit' | 'delete'
  disabled?: boolean
}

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

// Single source of truth for which items appear in the "..." menu.
// Rules:
// - Pin / Unpin: posts only, hidden when showPinOption is false (e.g. hide-pin on someone else's profile).
// - Edit: owner only (never for anyone else, including moderators).
// - Delete: owner or moderator.
// - Report: anyone who is NOT the owner (including moderators and pinned posts on others' profiles).
const menuItems = computed<MenuItem[]>(() => {
  const items: MenuItem[] = []

  if (props.showPinOption) {
    items.push({
      action: 'togglePin',
      label: props.isPinned ? 'Unpin' : 'Pin to my board',
      disabled: Boolean(props.pinBusy),
    })
  }

  if (props.isOwner) {
    items.push({ action: 'edit', label: 'Edit', tone: 'edit' })
    items.push({ action: 'delete', label: 'Delete', tone: 'delete' })
  } else {
    items.push({ action: 'report', label: 'Report' })
    if (props.isModerator) {
      items.push({ action: 'delete', label: 'Delete', tone: 'delete' })
    }
  }

  return items
})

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
    updateMenuPosition()
    addListeners()
    await nextTick()
    updateMenuPosition()
  } else {
    removeListeners()
  }
})

// Close if the user navigates to another route.
watch(
  () => route?.fullPath,
  () => {
    close()
  },
)

onUnmounted(() => {
  removeListeners()
  close()
})

function choose(action: MenuAction) {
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
  <!-- Only render the trigger and menu when there is at least one item; never open an empty menu. -->
  <div v-if="menuItems.length > 0" ref="rootRef" class="owner-menu-container">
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
        <button
          v-for="item in menuItems"
          :key="item.action"
          type="button"
          class="owner-menu-item"
          :class="{
            'btn-menu-edit': item.tone === 'edit',
            'btn-menu-delete': item.tone === 'delete',
          }"
          role="menuitem"
          :disabled="item.disabled"
          @click="choose(item.action)"
        >
          {{ item.label }}
        </button>
      </div>
    </Teleport>
  </div>
</template>
