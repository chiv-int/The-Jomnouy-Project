import { createRouter, createWebHistory } from 'vue-router'
import { useSessionStore } from '@/stores/session'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    moderatorOnly?: boolean
    hideShell?: boolean
    hideMainSidebar?: boolean
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: () => import('@/views/HomeView.vue') },
    // Splash, Login, and Sign up screens (standalone layout without header/sidebar).
    {
      path: '/splash',
      name: 'splash',
      component: () => import('@/views/SplashView.vue'),
      meta: { hideShell: true },
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { hideShell: true },
    },
    {
      path: '/signup',
      name: 'signup',
      component: () => import('@/views/SignUpView.vue'),
      meta: { hideShell: true },
    },
    // "/posts/new" must come before "/posts/:id" so "new" is not read as an id.
    {
      path: '/posts/new',
      name: 'post-new',
      component: () => import('@/views/CreatePostView.vue'),
      meta: { requiresAuth: true },
    },
    // Edit an existing post using the same form component.
    {
      path: '/posts/:id(\\d+)/edit',
      name: 'post-edit',
      component: () => import('@/views/CreatePostView.vue'),
      meta: { requiresAuth: true },
    },
    // The detail page: ":id" is the route parameter, e.g. /posts/3 (digits only).
    {
      path: '/posts/:id(\\d+)',
      name: 'post-detail',
      component: () => import('@/views/PostDetailView.vue'),
    },
    // Anyone can open anyone's profile: /users/2 shows user 2 and their pinned posts.
    {
      path: '/users/:id(\\d+)',
      name: 'profile',
      component: () => import('@/views/ProfileView.vue'),
    },
    // "/profile" is a shortcut to my own profile (requires login).
    {
      path: '/profile',
      redirect: () => {
        const user = useSessionStore().currentUser
        if (!user) return { name: 'login', query: { redirect: '/profile' } }
        return { name: 'profile', params: { id: user.id } }
      },
    },
    // Account settings page (read-only summary, behind the login guard).
    {
      path: '/settings',
      name: 'settings',
      component: () => import('@/views/SettingsView.vue'),
      meta: { requiresAuth: true },
    },
    // Moderator-only pages: protected by the beforeEach guard below (and RolesGuard on the API).
    {
      path: '/moderation',
      name: 'moderation',
      component: () => import('@/views/ModerationView.vue'),
      meta: { requiresAuth: true, moderatorOnly: true, hideMainSidebar: true },
    },
    {
      path: '/moderation/banned-users',
      name: 'moderation-banned',
      component: () => import('@/views/ModerationBannedUsersView.vue'),
      meta: { requiresAuth: true, moderatorOnly: true, hideMainSidebar: true },
    },
    {
      path: '/moderation/content',
      name: 'moderation-content',
      component: () => import('@/views/ModerationAllContentView.vue'),
      meta: { requiresAuth: true, moderatorOnly: true, hideMainSidebar: true },
    },
    {
      path: '/moderation/announcements',
      name: 'moderation-announcements',
      component: () => import('@/views/ModerationAnnouncementsView.vue'),
      meta: { requiresAuth: true, moderatorOnly: true, hideMainSidebar: true },
    },
    // The 404 page goes last: it matches every path that nothing above matched.
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
    },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

// Client-side route guard for UX (real security is enforced by JwtAuthGuard & RolesGuard on the API).
router.beforeEach((to) => {
  const session = useSessionStore()

  // Logged-in users do not need the login or signup pages.
  if ((to.name === 'login' || to.name === 'signup') && session.isLoggedIn) {
    return { name: 'home' }
  }

  // Protected pages send guests to /login and remember where they wanted to go.
  if ((to.meta.requiresAuth || to.meta.moderatorOnly) && !session.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  // Members who open a moderator page are sent home with ?denied=1.
  if (to.meta.moderatorOnly && !session.isModerator) {
    return { name: 'home', query: { denied: '1' } }
  }
})

export default router
