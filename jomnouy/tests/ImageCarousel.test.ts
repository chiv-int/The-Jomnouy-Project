import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ImageCarousel from '@/components/ImageCarousel.vue'
import type { PostImage } from '@/types'

const THREE_IMAGES: PostImage[] = [
  { id: 1, url: '/uploads/one.png' },
  { id: 2, url: '/uploads/two.png' },
  { id: 3, url: '/uploads/three.png' },
]

describe('ImageCarousel', () => {
  const scrollToSpy = vi.fn()

  beforeEach(() => {
    scrollToSpy.mockClear()
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
      value: scrollToSpy,
      configurable: true,
    })
    Object.defineProperty(window, 'matchMedia', {
      value: vi.fn(() => ({ matches: false })),
      configurable: true,
    })
  })

  it('shows only the image with no arrows, dots, or counter when there is 1 image', () => {
    const wrapper = mount(ImageCarousel, {
      props: {
        images: [THREE_IMAGES[0]!],
        title: 'Single lamp',
      },
    })

    expect(wrapper.find('img').attributes('alt')).toBe('Image 1 of 1 for the post Single lamp')
    expect(wrapper.find('button[aria-label="Previous image"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="Next image"]').exists()).toBe(false)
    expect(wrapper.findAll('button[aria-label^="Go to image"]')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('1 / 1')
    wrapper.unmount()
  })

  it('shows 3 dots and "1 / 3", hides Previous on first, and Next moves to "2 / 3" then hides Next on last', async () => {
    const wrapper = mount(ImageCarousel, {
      props: {
        images: THREE_IMAGES,
        title: 'Bike photos',
      },
    })

    const dots = wrapper.findAll('button[aria-label^="Go to image"]')
    expect(dots).toHaveLength(3)
    expect(dots[0]!.attributes('aria-current')).toBe('true')
    expect(wrapper.text()).toContain('1 / 3')
    expect(wrapper.find('button[aria-label="Previous image"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="Next image"]').exists()).toBe(true)

    await wrapper.get('button[aria-label="Next image"]').trigger('click')
    expect(wrapper.text()).toContain('2 / 3')
    expect(dots[1]!.attributes('aria-current')).toBe('true')
    expect(dots[0]!.attributes('aria-current')).toBeUndefined()
    expect(wrapper.find('button[aria-label="Previous image"]').exists()).toBe(true)

    await wrapper.get('button[aria-label="Next image"]').trigger('click')
    expect(wrapper.text()).toContain('3 / 3')
    expect(dots[2]!.attributes('aria-current')).toBe('true')
    expect(wrapper.find('button[aria-label="Next image"]').exists()).toBe(false)

    // Jumping directly via dot updates active state.
    await dots[0]!.trigger('click')
    expect(wrapper.text()).toContain('1 / 3')
    expect(scrollToSpy).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('moves forward with ArrowRight and backward with ArrowLeft', async () => {
    const wrapper = mount(ImageCarousel, {
      props: {
        images: THREE_IMAGES,
        title: 'Tent',
      },
    })

    const track = wrapper.get('[tabindex="0"]')
    await track.trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.text()).toContain('2 / 3')

    await track.trigger('keydown', { key: 'ArrowLeft' })
    expect(wrapper.text()).toContain('1 / 3')
    wrapper.unmount()
  })

  it('emits open with the clicked slide index', async () => {
    const wrapper = mount(ImageCarousel, {
      props: {
        images: THREE_IMAGES,
        title: 'Desk',
      },
    })

    await wrapper.get('button[aria-label="Open image 2 of 3 for the post Desk"]').trigger('click')
    expect(wrapper.emitted('open')).toEqual([[1]])
    wrapper.unmount()
  })

  it('sets loading="lazy" and decoding="async" only on slides after the first', () => {
    const wrapper = mount(ImageCarousel, {
      props: {
        images: THREE_IMAGES,
        title: 'Books',
      },
    })

    const imgs = wrapper.findAll('img')
    expect(imgs[0]!.attributes('loading')).toBeUndefined()
    expect(imgs[0]!.attributes('decoding')).toBeUndefined()
    expect(imgs[1]!.attributes('loading')).toBe('lazy')
    expect(imgs[1]!.attributes('decoding')).toBe('async')
    expect(imgs[2]!.attributes('loading')).toBe('lazy')
    expect(imgs[2]!.attributes('decoding')).toBe('async')
    wrapper.unmount()
  })
})
