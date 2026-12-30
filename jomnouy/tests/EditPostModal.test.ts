import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import EditPostModal from '@/components/EditPostModal.vue'
import { usePostsStore } from '@/stores/posts'
import type { Post } from '@/types'

vi.mock('vue-router', () => ({
  onBeforeRouteLeave: vi.fn(),
}))

function makePost(overrides: Partial<Post> = {}): Post {
  return {
    id: 7,
    userId: 1,
    title: 'Desk lamp',
    content: 'Warm LED desk lamp in good condition.',
    category: 'Sell',
    images: [
      { id: 101, url: '/uploads/lamp-1.jpg' },
      { id: 102, url: '/uploads/lamp-2.jpg' },
    ],
    isClosed: false,
    createdAt: '2026-12-20T10:00:00.000Z',
    author: { id: 1, username: 'sokha', displayName: 'Sokha' },
    ...overrides,
  }
}

function makeFile(name: string, type = 'image/png', sizeBytes = 1024): File {
  const file = new File(['data'], name, { type })
  Object.defineProperty(file, 'size', { value: sizeBytes })
  return file
}

describe('EditPostModal image editing flow', () => {
  const createObjectURLSpy = vi.fn((file: File) => `blob:edit-${file.name}`)
  const revokeObjectURLSpy = vi.fn()

  beforeEach(() => {
    document.body.innerHTML = ''
    setActivePinia(createPinia())
    createObjectURLSpy.mockClear()
    revokeObjectURLSpy.mockClear()
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURLSpy, configurable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURLSpy, configurable: true })
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('calls API in order PATCH -> DELETE -> POST on Save changes', async () => {
    const store = usePostsStore()
    const callOrder: string[] = []
    const originalPost = makePost()
    const patchedPost = makePost({ title: 'Updated desk lamp' })
    const finalPost = makePost({
      title: 'Updated desk lamp',
      images: [
        { id: 102, url: '/uploads/lamp-2.jpg' },
        { id: 103, url: '/uploads/lamp-3.png' },
      ],
    })

    const updateSpy = vi.spyOn(store, 'updatePost').mockImplementation(async () => {
      callOrder.push('PATCH')
      return patchedPost
    })
    const deleteSpy = vi.spyOn(store, 'deletePostImage').mockImplementation(async () => {
      callOrder.push('DELETE')
    })
    const uploadSpy = vi.spyOn(store, 'uploadPostImages').mockImplementation(async () => {
      callOrder.push('POST')
      return finalPost
    })

    const wrapper = mount(EditPostModal, {
      props: { open: false, post: originalPost },
      attachTo: document.body,
    })
    await wrapper.setProps({ open: true })
    await flushPromises()

    const titleInput = document.body.querySelector<HTMLInputElement>('input[type="text"]')!
    titleInput.value = 'Updated desk lamp'
    titleInput.dispatchEvent(new Event('input', { bubbles: true }))

    // Mark first saved image for removal (no API call yet).
    const removeFirstBtn = document.body.querySelector<HTMLButtonElement>(
      'button[aria-label="Remove image 1"]',
    )!
    removeFirstBtn.click()
    await flushPromises()
    expect(deleteSpy).not.toHaveBeenCalled()

    // Select a new file (no API call yet).
    const fileInput = document.body.querySelector<HTMLInputElement>('input[type="file"]')!
    const newFile = makeFile('lamp-3.png')
    Object.defineProperty(fileInput, 'files', { value: [newFile], configurable: true })
    fileInput.dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()
    expect(uploadSpy).not.toHaveBeenCalled()

    // Save changes.
    document.body.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()

    expect(callOrder).toEqual(['PATCH', 'DELETE', 'POST'])
    expect(updateSpy).toHaveBeenCalledWith(7, {
      category: 'Sell',
      title: 'Updated desk lamp',
      content: originalPost.content,
      isClosed: false,
    })
    expect(deleteSpy).toHaveBeenCalledWith(7, 101)
    expect(uploadSpy).toHaveBeenCalledWith(7, [newFile])
    expect(wrapper.emitted('saved')).toEqual([[finalPost]])
    expect(wrapper.emitted('close')).toBeTruthy()
    wrapper.unmount()
  })

  it('does nothing on Cancel and discards temporary choices', async () => {
    const store = usePostsStore()
    const updateSpy = vi.spyOn(store, 'updatePost')
    const deleteSpy = vi.spyOn(store, 'deletePostImage')
    const uploadSpy = vi.spyOn(store, 'uploadPostImages')

    const wrapper = mount(EditPostModal, {
      props: { open: false, post: makePost() },
      attachTo: document.body,
    })
    await wrapper.setProps({ open: true })
    await flushPromises()

    // Remove a saved image and attach a new file.
    document.body.querySelector<HTMLButtonElement>('button[aria-label="Remove image 1"]')!.click()
    const fileInput = document.body.querySelector<HTMLInputElement>('input[type="file"]')!
    Object.defineProperty(fileInput, 'files', {
      value: [makeFile('temp.png')],
      configurable: true,
    })
    fileInput.dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()

    // Click Cancel.
    const cancelBtn = Array.from(document.body.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cancel',
    )!
    cancelBtn.click()
    await wrapper.setProps({ open: false })
    await flushPromises()

    expect(updateSpy).not.toHaveBeenCalled()
    expect(deleteSpy).not.toHaveBeenCalled()
    expect(uploadSpy).not.toHaveBeenCalled()
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:edit-temp.png')

    // Reopening starts fresh with no draft.
    await wrapper.setProps({ open: true })
    await flushPromises()
    expect(document.body.textContent).toContain('2 of 5 images')
    expect(document.body.textContent).not.toContain('Will be removed')
    wrapper.unmount()
  })

  it('keeps the modal open and shows which step failed when upload fails', async () => {
    const store = usePostsStore()
    const originalPost = makePost()
    vi.spyOn(store, 'updatePost').mockResolvedValue(originalPost)
    vi.spyOn(store, 'deletePostImage').mockResolvedValue()
    vi.spyOn(store, 'uploadPostImages').mockRejectedValue(new Error('Image rejected'))
    vi.spyOn(store, 'refreshPost').mockResolvedValue(
      makePost({ images: [{ id: 102, url: '/uploads/lamp-2.jpg' }] }),
    )

    const wrapper = mount(EditPostModal, {
      props: { open: false, post: originalPost },
      attachTo: document.body,
    })
    await wrapper.setProps({ open: true })
    await flushPromises()

    const fileInput = document.body.querySelector<HTMLInputElement>('input[type="file"]')!
    Object.defineProperty(fileInput, 'files', {
      value: [makeFile('bad.png')],
      configurable: true,
    })
    fileInput.dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()

    document.body.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()

    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not upload new images: Image rejected',
    )
    expect(wrapper.emitted('close')).toBeUndefined()
    // New file stays selected so the user can retry or remove it.
    expect(document.body.querySelector('img[alt*="bad.png"]')).toBeTruthy()
    wrapper.unmount()
  })
})
