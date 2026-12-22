import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ReportModal from '@/components/ReportModal.vue'
import { usePostsStore } from '@/stores/posts'

vi.mock('vue-router', () => ({
  onBeforeRouteLeave: vi.fn(),
}))

describe('ReportModal', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    setActivePinia(createPinia())
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('requires a reason before submitting', async () => {
    const wrapper = mount(ReportModal, {
      props: { open: false, targetLabel: 'post', postId: 2, commentId: null },
      attachTo: document.body,
    })
    await wrapper.setProps({ open: true })

    const form = document.body.querySelector('form')!
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()

    expect(document.body.textContent).toContain('Choose a reason.')
    wrapper.unmount()
  })

  it('validates Other details, sends { reason, details }, and shows thank-you popup', async () => {
    const store = usePostsStore()
    const submitSpy = vi.spyOn(store, 'submitReport').mockResolvedValue({
      id: 1,
      reporterId: 1,
      reason: 'Other',
      details: 'Suspicious payment link.',
      postId: 2,
      commentId: null,
      status: 'pending',
      createdAt: new Date().toISOString(),
    })

    const wrapper = mount(ReportModal, {
      props: { open: false, targetLabel: 'post', postId: 2, commentId: null },
      attachTo: document.body,
    })
    await wrapper.setProps({ open: true })

    const otherRadio = document.body.querySelector<HTMLInputElement>('input[value="Other"]')!
    otherRadio.checked = true
    otherRadio.dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()

    const textarea = document.body.querySelector('textarea')!
    expect(textarea).toBeTruthy()
    textarea.value = 'abc'
    textarea.dispatchEvent(new Event('input', { bubbles: true }))

    document.body.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    expect(document.body.textContent).toContain(
      'Please describe the problem in 5 to 300 characters.',
    )
    expect(submitSpy).not.toHaveBeenCalled()

    textarea.value = 'Suspicious payment link.'
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
    document.body.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()

    expect(submitSpy).toHaveBeenCalledWith({
      reason: 'Other',
      details: 'Suspicious payment link.',
      postId: 2,
      commentId: null,
    })
    expect(document.body.textContent).toContain(
      'Thank you for your report. A moderator will review it.',
    )
    wrapper.unmount()
  })

  it('shows server error inside the dialog and does not show thank-you popup on failure', async () => {
    const store = usePostsStore()
    vi.spyOn(store, 'submitReport').mockRejectedValue(new Error('Server refused report'))

    const wrapper = mount(ReportModal, {
      props: { open: false, targetLabel: 'post', postId: 2, commentId: null },
      attachTo: document.body,
    })
    await wrapper.setProps({ open: true })

    const spamRadio = document.body.querySelector<HTMLInputElement>('input[value="Spam"]')!
    spamRadio.checked = true
    spamRadio.dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()

    document.body.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()

    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain(
      'Server refused report',
    )
    expect(document.body.textContent).not.toContain('Thank you for your report.')
    wrapper.unmount()
  })
})
