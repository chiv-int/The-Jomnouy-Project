import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import EditCommentModal from '@/components/EditCommentModal.vue'
import { usePostsStore } from '@/stores/posts'
import type { PostComment } from '@/types'

vi.mock('vue-router', () => ({
  onBeforeRouteLeave: vi.fn(),
}))

function makeComment(overrides: Partial<PostComment> = {}): PostComment {
  return {
    id: 4,
    postId: 7,
    userId: 1,
    parentId: null,
    content: 'Original comment',
    images: [
      { id: 201, url: '/uploads/c-1.jpg' },
      { id: 202, url: '/uploads/c-2.jpg' },
    ],
    author: { id: 1, username: 'dara', displayName: 'Dara' },
    ...overrides,
  }
}

function makeFile(name: string, type = 'image/png', sizeBytes = 1024): File {
  const file = new File(['data'], name, { type })
  Object.defineProperty(file, 'size', { value: sizeBytes })
  return file
}

describe('EditCommentModal image editing flow', () => {
  const createObjectURLSpy = vi.fn((file: File) => `blob:comment-${file.name}`)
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
    const original = makeComment()
    const finalComment = makeComment({
      content: 'Updated comment',
      images: [
        { id: 202, url: '/uploads/c-2.jpg' },
        { id: 203, url: '/uploads/c-3.png' },
      ],
    })

    const updateSpy = vi.spyOn(store, 'updateComment').mockImplementation(async () => {
      callOrder.push('PATCH')
      return makeComment({ content: 'Updated comment' })
    })
    const deleteSpy = vi.spyOn(store, 'deleteCommentImage').mockImplementation(async () => {
      callOrder.push('DELETE')
    })
    const uploadSpy = vi.spyOn(store, 'uploadCommentImages').mockImplementation(async () => {
      callOrder.push('POST')
      return finalComment
    })

    const wrapper = mount(EditCommentModal, {
      props: { open: false, comment: original },
      attachTo: document.body,
    })
    await wrapper.setProps({ open: true })
    await flushPromises()

    const textarea = document.body.querySelector('textarea')!
    textarea.value = 'Updated comment'
    textarea.dispatchEvent(new Event('input', { bubbles: true }))

    // Mark first saved image for removal (no API call yet).
    document.body.querySelector<HTMLButtonElement>('button[aria-label="Remove image 1"]')!.click()
    await flushPromises()
    expect(deleteSpy).not.toHaveBeenCalled()

    // Add a new file (no API call yet).
    const fileInput = document.body.querySelector<HTMLInputElement>('input[type="file"]')!
    const newFile = makeFile('c-3.png')
    Object.defineProperty(fileInput, 'files', { value: [newFile], configurable: true })
    fileInput.dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()
    expect(uploadSpy).not.toHaveBeenCalled()

    // Save changes.
    document.body.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()

    expect(callOrder).toEqual(['PATCH', 'DELETE', 'POST'])
    expect(updateSpy).toHaveBeenCalledWith(4, 'Updated comment')
    expect(deleteSpy).toHaveBeenCalledWith(4, 201)
    expect(uploadSpy).toHaveBeenCalledWith(4, [newFile])
    expect(wrapper.emitted('saved')).toEqual([[finalComment]])
    expect(wrapper.emitted('close')).toBeTruthy()
    wrapper.unmount()
  })

  it('does nothing on Cancel and revokes preview URLs', async () => {
    const store = usePostsStore()
    const updateSpy = vi.spyOn(store, 'updateComment')
    const deleteSpy = vi.spyOn(store, 'deleteCommentImage')
    const uploadSpy = vi.spyOn(store, 'uploadCommentImages')

    const wrapper = mount(EditCommentModal, {
      props: { open: false, comment: makeComment() },
      attachTo: document.body,
    })
    await wrapper.setProps({ open: true })
    await flushPromises()

    const fileInput = document.body.querySelector<HTMLInputElement>('input[type="file"]')!
    Object.defineProperty(fileInput, 'files', {
      value: [makeFile('cancel.png')],
      configurable: true,
    })
    fileInput.dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()

    const cancelBtn = Array.from(document.body.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cancel',
    )!
    cancelBtn.click()
    await wrapper.setProps({ open: false })
    await flushPromises()

    expect(updateSpy).not.toHaveBeenCalled()
    expect(deleteSpy).not.toHaveBeenCalled()
    expect(uploadSpy).not.toHaveBeenCalled()
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:comment-cancel.png')
    wrapper.unmount()
  })

  it('keeps the modal open and shows step error when image upload fails', async () => {
    const store = usePostsStore()
    const original = makeComment()
    vi.spyOn(store, 'updateComment').mockResolvedValue(original)
    vi.spyOn(store, 'deleteCommentImage').mockResolvedValue()
    vi.spyOn(store, 'uploadCommentImages').mockRejectedValue(new Error('Upload denied'))

    const wrapper = mount(EditCommentModal, {
      props: { open: false, comment: original },
      attachTo: document.body,
    })
    await wrapper.setProps({ open: true })
    await flushPromises()

    const fileInput = document.body.querySelector<HTMLInputElement>('input[type="file"]')!
    Object.defineProperty(fileInput, 'files', {
      value: [makeFile('fail.png')],
      configurable: true,
    })
    fileInput.dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()

    document.body.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()

    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not upload new images: Upload denied',
    )
    expect(wrapper.emitted('close')).toBeUndefined()
    expect(document.body.querySelector('img[alt*="fail.png"]')).toBeTruthy()
    wrapper.unmount()
  })
})
