import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import { usePostsStore } from '@/stores/posts'

async function mountHome(initialUrl: string) {
  const pinia = createPinia()
  setActivePinia(pinia)

  const postsStore = usePostsStore()
  const loadPostsSpy = vi.spyOn(postsStore, 'loadPosts').mockResolvedValue()
  vi.spyOn(postsStore, 'searchPeople').mockResolvedValue()
  vi.spyOn(postsStore, 'loadMyPins').mockResolvedValue()

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', name: 'home', component: HomeView }],
  })
  await router.push(initialUrl)
  await router.isReady()

  const wrapper = mount(HomeView, {
    global: { plugins: [pinia, router] },
  })
  await flushPromises()
  return { wrapper, router, loadPostsSpy }
}

describe('HomeView sort URL sync', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('reads ?sort=oldest from the URL and passes order: asc to loadPosts', async () => {
    const { wrapper, loadPostsSpy } = await mountHome('/?sort=oldest&page=2')

    expect(loadPostsSpy).toHaveBeenCalledTimes(1)
    expect(loadPostsSpy).toHaveBeenCalledWith(
      expect.objectContaining({ order: 'asc', page: 2 }),
    )
    const select = wrapper.get('select[aria-label="Sort posts"]').element as HTMLSelectElement
    expect(select.value).toBe('oldest')
    wrapper.unmount()
  })

  it('ignores unknown ?sort values and falls back to newest (order: desc)', async () => {
    const { wrapper, loadPostsSpy } = await mountHome('/?sort=sideways')

    expect(loadPostsSpy).toHaveBeenCalledTimes(1)
    expect(loadPostsSpy).toHaveBeenCalledWith(
      expect.objectContaining({ order: 'desc', page: 1 }),
    )
    const select = wrapper.get('select[aria-label="Sort posts"]').element as HTMLSelectElement
    expect(select.value).toBe('newest')
    wrapper.unmount()
  })

  it('updates URL query and resets page to 1 when the user changes sort', async () => {
    const { wrapper, router, loadPostsSpy } = await mountHome('/?category=Rent&page=2')
    const pushSpy = vi.spyOn(router, 'push')

    await wrapper.get('select[aria-label="Sort posts"]').setValue('oldest')
    await flushPromises()

    expect(pushSpy).toHaveBeenCalledWith({
      name: 'home',
      query: { category: 'Rent', sort: 'oldest' },
    })
    expect(loadPostsSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ category: 'Rent', order: 'asc', page: 1 }),
    )
    wrapper.unmount()
  })
})
