import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import ItemActionsMenu from '@/components/ItemActionsMenu.vue'

// Minimal mocked route so ItemActionsMenu's route watcher works in isolation.
const mockRoute = reactive({ fullPath: '/' })
vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
}))

function getMenuItemLabels(): string[] {
  return Array.from(document.body.querySelectorAll('[role="menuitem"]')).map((el) =>
    (el.textContent ?? '').trim(),
  )
}

describe('ItemActionsMenu matrix & behavior', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    mockRoute.fullPath = '/'
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  async function mountAndOpen(props: {
    menuId: string
    isOwner: boolean
    isModerator: boolean
    showPinOption?: boolean
    isPinned?: boolean
  }) {
    const wrapper = mount(ItemActionsMenu, {
      props,
      attachTo: document.body,
    })
    const trigger = wrapper.find('button[aria-haspopup="menu"]')
    expect(trigger.exists()).toBe(true)
    await trigger.trigger('click')
    const labels = getMenuItemLabels()
    expect(labels.length).toBeGreaterThan(0)
    return { wrapper, labels }
  }

  it('own post shows Pin, Edit, Delete (no Report)', async () => {
    const { wrapper, labels } = await mountAndOpen({
      menuId: 'test-own-post',
      isOwner: true,
      isModerator: false,
      showPinOption: true,
      isPinned: false,
    })
    expect(labels).toEqual(['Pin to my board', 'Edit', 'Delete'])
    expect(labels).not.toContain('Report')
    wrapper.unmount()
  })

  it('other user post shows Pin and Report (no Edit or Delete)', async () => {
    const { wrapper, labels } = await mountAndOpen({
      menuId: 'test-other-post',
      isOwner: false,
      isModerator: false,
      showPinOption: true,
      isPinned: false,
    })
    expect(labels).toEqual(['Pin to my board', 'Report'])
    expect(labels).not.toContain('Edit')
    expect(labels).not.toContain('Delete')
    wrapper.unmount()
  })

  it('other user pinned post with hide-pin (showPinOption=false) still shows Report', async () => {
    const { wrapper, labels } = await mountAndOpen({
      menuId: 'test-other-pinned-post',
      isOwner: false,
      isModerator: false,
      showPinOption: false,
    })
    expect(labels).toEqual(['Report'])
    expect(labels).not.toContain('Pin to my board')
    expect(labels).not.toContain('Unpin')
    wrapper.unmount()
  })

  it('moderator on other user post shows Pin, Report, and Delete (never Edit)', async () => {
    const { wrapper, labels } = await mountAndOpen({
      menuId: 'test-mod-post',
      isOwner: false,
      isModerator: true,
      showPinOption: true,
      isPinned: true,
    })
    expect(labels).toEqual(['Unpin', 'Report', 'Delete'])
    expect(labels).not.toContain('Edit')
    wrapper.unmount()
  })

  it('own comment shows Edit and Delete (no Pin or Report)', async () => {
    const { wrapper, labels } = await mountAndOpen({
      menuId: 'test-own-comment',
      isOwner: true,
      isModerator: false,
      showPinOption: false,
    })
    expect(labels).toEqual(['Edit', 'Delete'])
    wrapper.unmount()
  })

  it('other user comment shows only Report', async () => {
    const { wrapper, labels } = await mountAndOpen({
      menuId: 'test-other-comment',
      isOwner: false,
      isModerator: false,
      showPinOption: false,
    })
    expect(labels).toEqual(['Report'])
    wrapper.unmount()
  })

  it('closes on Escape and allows only one menu open at a time', async () => {
    const first = mount(ItemActionsMenu, {
      props: { menuId: 'single-1', isOwner: false, isModerator: false, showPinOption: false },
      attachTo: document.body,
    })
    const second = mount(ItemActionsMenu, {
      props: { menuId: 'single-2', isOwner: false, isModerator: false, showPinOption: false },
      attachTo: document.body,
    })

    await first.find('button[aria-haspopup="menu"]').trigger('click')
    expect(document.body.querySelectorAll('[role="menu"]').length).toBe(1)

    await second.find('button[aria-haspopup="menu"]').trigger('click')
    expect(document.body.querySelectorAll('[role="menu"]').length).toBe(1)
    expect(first.find('button[aria-haspopup="menu"]').attributes('aria-expanded')).toBe('false')
    expect(second.find('button[aria-haspopup="menu"]').attributes('aria-expanded')).toBe('true')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await second.vm.$nextTick()
    expect(document.body.querySelectorAll('[role="menu"]').length).toBe(0)

    first.unmount()
    second.unmount()
  })
})
