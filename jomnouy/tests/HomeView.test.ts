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

describe('HomeView default newest-first ordering', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('ignores ?sort=oldest in the URL and always requests order: desc', async () => {
    const { wrapper, loadPostsSpy } = await mountHome('/?sort=oldest&page=2')

    expect(loadPostsSpy).toHaveBeenCalledTimes(1)
    expect(loadPostsSpy).toHaveBeenCalledWith(
      expect.objectContaining({ order: 'desc', page: 2 }),
    )
    expect(wrapper.find('button[aria-pressed]').exists()).toBe(false)
    expect(wrapper.find('select[aria-label="Sort posts"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
