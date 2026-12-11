import { computed, ref } from 'vue'

// One shared ref across the whole app so at most ONE "..." menu can be open at any time.
const openMenuId = ref<string | null>(null)

export function useOpenMenu(id: string | (() => string)) {
  const readId = () => (typeof id === 'function' ? id() : id)

  const isOpen = computed(() => openMenuId.value === readId())

  function toggle() {
    const currentId = readId()
    openMenuId.value = openMenuId.value === currentId ? null : currentId
  }

  function close() {
    if (openMenuId.value === readId()) {
      openMenuId.value = null
    }
  }

  return { isOpen, toggle, close }
}
