import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ImagePicker from '@/components/ImagePicker.vue'

function makeFile(name: string, type: string, sizeBytes: number): File {
  const file = new File(['x'], name, { type })
  Object.defineProperty(file, 'size', { value: sizeBytes })
  return file
}

function setInputFiles(input: HTMLInputElement, files: File[]) {
  Object.defineProperty(input, 'files', {
    value: files,
    configurable: true,
  })
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('ImagePicker', () => {
  let urlCounter = 0
  const createObjectURLSpy = vi.fn((file: File) => `blob:test-${++urlCounter}-${file.name}`)
  const revokeObjectURLSpy = vi.fn()
  const fetchSpy = vi.fn()

  beforeEach(() => {
    urlCounter = 0
    createObjectURLSpy.mockClear()
    revokeObjectURLSpy.mockClear()
    fetchSpy.mockClear()
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURLSpy, configurable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURLSpy, configurable: true })
    vi.stubGlobal('fetch', fetchSpy)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('rejects a wrong file type and a file over 5 MB', async () => {
    const wrapper = mount(ImagePicker, {
      props: { max: 5, modelValue: [] },
    })

    const input = wrapper.get('input[type="file"]').element as HTMLInputElement
    const badType = makeFile('icon.svg', 'image/svg+xml', 1024)
    const tooLarge = makeFile('huge.png', 'image/png', 5 * 1024 * 1024 + 1)

    setInputFiles(input, [badType, tooLarge])
    await flushPromises()

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    const text = wrapper.text()
    expect(text).toContain('icon.svg: only PNG, JPEG, or WebP images are allowed.')
    expect(text).toContain('huge.png: must be 5 MB or smaller.')
    expect(text).toContain('0 of 5 images')
    wrapper.unmount()
  })

  it('accepts valid images up to max and rejects a 6th image', async () => {
    const existing = [
      { id: 1, url: '/uploads/one.png' },
      { id: 2, url: '/uploads/two.png' },
      { id: 3, url: '/uploads/three.png' },
    ]
    const wrapper = mount(ImagePicker, {
      props: { max: 5, existing, modelValue: [] },
    })

    const input = wrapper.get('input[type="file"]').element as HTMLInputElement
    const f1 = makeFile('four.png', 'image/png', 1024)
    const f2 = makeFile('five.jpg', 'image/jpeg', 1024)
    const f3 = makeFile('six.webp', 'image/webp', 1024)

    setInputFiles(input, [f1, f2, f3])
    await flushPromises()

    const emitted = wrapper.emitted('update:modelValue')
    expect(emitted).toBeTruthy()
    expect(emitted![0]![0]).toEqual([f1, f2])
    expect(wrapper.text()).toContain('six.webp: maximum of 5 images reached.')
    wrapper.unmount()
  })

  it('shows previews with object URLs and revokes them on remove and unmount', async () => {
    const f1 = makeFile('first.png', 'image/png', 1024)
    const f2 = makeFile('second.jpg', 'image/jpeg', 1024)

    const wrapper = mount(ImagePicker, {
      props: { max: 5, modelValue: [f1, f2] },
    })

    expect(wrapper.text()).toContain('2 of 5 images')
    const imgs = wrapper.findAll('img')
    expect(imgs).toHaveLength(2)
    expect(imgs[0]!.attributes('src')).toBe('blob:test-1-first.png')
    expect(imgs[1]!.attributes('src')).toBe('blob:test-2-second.jpg')

    await wrapper.get('button[aria-label="Remove image 1"]').trigger('click')
    const emitted = wrapper.emitted('update:modelValue')
    expect(emitted![0]![0]).toEqual([f2])

    // Simulate parent updating v-model.
    await wrapper.setProps({ modelValue: [f2] })
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:test-1-first.png')

    wrapper.unmount()
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:test-2-second.jpg')
  })

  it('removing a saved image only marks it (Undo appears) and never calls the API', async () => {
    const wrapper = mount(ImagePicker, {
      props: {
        max: 5,
        existing: [{ id: 10, url: '/uploads/saved.jpg' }],
        modelValue: [],
      },
    })

    expect(wrapper.text()).toContain('1 of 5 images')

    await wrapper.get('button[aria-label="Remove image 1"]').trigger('click')
    await flushPromises()

    expect(wrapper.emitted('remove-existing')).toEqual([[10]])
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('0 of 5 images')
    expect(wrapper.text()).toContain('Will be removed')
    expect(wrapper.find('button[aria-label="Undo remove image 1"]').exists()).toBe(true)

    await wrapper.get('button[aria-label="Undo remove image 1"]').trigger('click')
    expect(wrapper.emitted('undo-remove-existing')).toEqual([[10]])
    expect(wrapper.text()).toContain('1 of 5 images')
    expect(fetchSpy).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
