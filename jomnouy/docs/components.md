# Component tree

Rule used everywhere: **props go down, events go up**. Shared server data lives in Pinia stores; temporary screen and modal state lives in the component.

## Stores (shared state)

| Store | Owns |
|---|---|
| `session` | `token` (in `localStorage`), public `currentUser` (`{ id, username, displayName, role }`, never `phone`), private `accountDetails` (`UserMe` for Settings only), `settingsLoading`/`settingsError`, derived `isLoggedIn`, `role`, `isModerator`; actions `login`, `register`, `logout`, `restore`, `loadAccountSettings`, `updateProfile`, `updatePhone`, `changePassword`, `checkUsernameAvailable` |
| `posts` | `posts`, `total`, `page`, `pageSize`, `totalPages`, derived `orderedPosts` (current user's pins first, most recently pinned first, then normal order, no duplicates), `matchingUsers` (People search, max 5), `currentPost`, `comments`, `myPins`, `loading` and `error` flags; actions `loadPosts`, `searchPeople`, `loadPost`, `loadMyPins`, `clearMyPins`, `isPinned`, `togglePin`, `removePinLocal`, `getCommentCount`, `addPost`, `refreshPost`, `uploadPostImages`, `deletePostImage`, `updatePost`, `deletePost`, `addComment`, `refreshComment`, `uploadCommentImages`, `deleteCommentImage`, `updateComment`, `deleteComment`, `submitReport` |
| `profile` | viewed `user`, `pins`, `pinnedPosts` (most recently pinned first), `posts`, `commentCount`, `loading` and `error` flags; actions `loadProfile`, `unpinPost`, `applyPinChange`, `applyPostUpdate`, `applyPostDelete` |
| `reports` | `reports`, `allPosts`, `allComments`, `users`, real DB `bannedUsers`, UI-ready `announcements`, derived counts (`pendingCount`, `resolvedCount`, `dismissedCount`, `activePinnedAnnouncement`), `loading` and `error`; actions `loadReports`, `loadBannedUsers`, `setReportStatus`, `warnAuthor`, `deleteReportedContent`, `deletePost`, `deleteComment`, `banUser`, `unbanUser`, `saveAnnouncement`, `togglePinAnnouncement`, `deleteAnnouncement` |
| `notifications` | `items` (up to 10 shown in panel), `unreadCount`, `status` (`idle` \| `loading` \| `error` \| `success`), `error`; latest-request-id guards discard stale responses; actions `fetch`, `fetchUnreadCount` (background-safe, never sets `status`/`error`), `markRead` (optimistic update with rollback on error), `markAllRead`, `remove`, `reset` (on logout/user switch) |

## Shared UI components

| Component | Props | Events | State |
|---|---|---|---|
| `AppModal` | `open: boolean`, `title: string`, `titleId: string`, `busy?: boolean` | `close` | Manages `role="dialog"`, `aria-modal="true"`, body scroll lock, focus move/trap/restore, Escape key close, and `onBeforeRouteLeave` navigation block while open |
| `ItemActionsMenu` | `menuId: string`, `isOwner: boolean`, `isModerator: boolean`, `label?: string`, `showPinOption?: boolean`, `isPinned?: boolean`, `pinBusy?: boolean` | `togglePin`, `edit`, `delete`, `report` | Uses `useOpenMenu(menuId)` so only one menu can be open at a time, and one `menuItems` computed as the single source of truth (never renders an empty trigger or menu). Teleported fixed dropdown (`z-index: 900`, opens downward and flips upward near viewport bottom); closes on Escape, outside click, scroll, or route change |
| `SharePostButton` | `postId: number` | none | Local `copied`, `announcement`, and `showManualCopy`. Copies absolute `/posts/:id` URL via `navigator.clipboard.writeText`, falls back to a hidden readonly input + `document.execCommand('copy')`, then a visible readonly input; announces via `aria-live="polite"` |
| `ImageCarousel` | `images: PostImage[]`, `title: string`, `height?: number` (default `480`) | `open(index: number)` | Solid horizontal scroll-snap carousel (zero libraries, no auto-play, no `IntersectionObserver`). Single image renders with no controls; 2+ images show solid `40px` left/right arrows (`v-if` hidden at ends), `"1 / 3"` top-right badge, and dot buttons (`24×24` tap target). Local `activeIndex` only, updated on button click, ArrowLeft/ArrowRight, and `requestAnimationFrame`-throttled scroll |
| `ImageViewerModal` | `open: boolean`, `images: PostImage[]`, `index: number`, `label: string`, `titleId: string` | `close`, `changeIndex(index: number)` | Thin shared wrapper around `AppModal` for full-size post and comment image viewing (Previous/Next, Escape, focus return) |
| `ImagePicker` | `max: number`, `existing?: PostImage[]`, `modelValue: File[]`, `removedIds?: number[]`, `disabled?: boolean`, `inputId?: string`, `label?: string` | `update:modelValue(files: File[])`, `remove-existing(imageId: number)`, `undo-remove-existing(imageId: number)` | Reusable multi-image picker (no drag-and-drop, no libraries). Validates MIME type (`PNG`, `JPEG`, `WebP`), size (`≤ 5 MB`), and total count (`existing not removed + new ≤ max`), creates and revokes `URL.createObjectURL` previews, shows `X of Y images`, and marks saved images as dimmed with `Undo` (never calls the API). The form component (`CreatePostView`, `EditPostModal`) owns `File[]` and `removedIds` — **not** a Pinia store |
| `EditPostModal` | `open: boolean`, `post: Post \| null` | `close`, `saved(post: Post)` | Local `category`, `title`, `content`, `isClosed`, `newFiles`, `removedImageIds`, `submitted`, `saving`, `serverError` (reset fresh on open/close; no drafts). Shows a `Status` (`Open` / `Closed`) radio control for `Help`, `Rent`, and `Sell` (hidden for `Question`; changing a closed post to `Question` saves `isClosed: false`). Uses `ImagePicker` (max 5). On Save, calls `PATCH` → `DELETE` removed images → `POST` new images; shows which step failed inside the modal and keeps choices for retry |
| `EditCommentModal` | `open: boolean`, `comment: PostComment \| null` | `close`, `saved(comment: PostComment)` | Local `content`, `newFiles`, `removedImageIds`, `submitted`, `saving`, `serverError` (reset fresh on open/close; no drafts). Uses `ImagePicker` (max 3). On Save, calls `PATCH` → `DELETE` removed images → `POST` new images; shows step error inside the modal and keeps choices for retry |
| `ConfirmDeleteModal` | `open: boolean`, `title: string`, `message?: string`, `deleting?: boolean`, `error?: string` | `close`, `confirm` | Stateless wrapper over `AppModal` asking "Are you sure?" |
| `ReportModal` | `open: boolean`, `targetLabel: 'post' \| 'comment'`, `postId: number \| null`, `commentId: number \| null` | `close` | Local `reason` (`Spam` / `AI-generated` / `Other`), `details` (textarea shown & required 5–300 trimmed chars only when `Other` is selected, cleared otherwise, with live character counter, `aria-describedby`, and `aria-live`), `submitted`, `sending`, `serverError`, and `thanksOpen`. Calls `postsStore.submitReport` and opens a second `AppModal` thank-you popup on success |
| `SkeletonCard` | none | none | none |
| `StatePanel` | `title: string`, `message?: string`, `actionLabel?: string` | `action` | none |

## App shell

```
App.vue
├── AppHeader         (hidden on standalone routes: /splash, /login, /signup)
├── SideBar           (hidden on standalone and /moderation* routes)
└── <RouterView>      (one lazy-loaded page below)
```

| Component | Props | Events | State |
|---|---|---|---|
| `App.vue` | none | none | local `isMobileNavOpen`; runs `useNotificationPolling()` (polls unread count while logged in & visible, slows to 5 min after 3 failures, resets on logout/user switch, cleans up on unmount); checks `route.meta.hideShell` and `route.meta.hideMainSidebar` |
| `AppHeader` | `hideMenuBtn?: boolean` | `toggleMenu` | reads `session` (`currentUser`, `isLoggedIn`, `isModerator`) via `storeToRefs`; when logged in renders `+ New post`, `NotificationBell`, and `AccountMenu`, when logged out renders `Log in` and `Sign up`; local `search` text synced to `?q=` |
| `NotificationBell` | none | none | shown only when `session.isLoggedIn`; reads `notifications` store (`items`, `unreadCount`, `status`, `error`) via `storeToRefs`; uses `useOpenMenu('notifications')` (single-open-menu rule). Renders a `40×40` bell `<button>` with solid green unread badge (`99+` over 99, hidden at 0) and `aria-live="polite"` announcement, plus a teleported right-aligned panel (`max 360px` / `100vw - 16px`, `z-index: 950`) with loading, error (`Try again`), empty (`You're all caught up.`), and success states. Plain text only (never `v-html`); clicking an item optimistically marks it read, closes the panel, and navigates to `/posts/:id` (with `#comment-<id>` when present); closes on Escape (restoring focus), outside click, outer scroll, route change, or item selection |
| `useNotificationPolling` | optional `{ intervalMs?, slowIntervalMs? }` (defaults: `VITE_NOTIFICATION_POLL_MS` or `60000`, slow `300000`) | none | composable mounted in `App.vue`; fetches unread count immediately on app start/login/account switch, polls while `document.visibilityState === 'visible'`, refreshes once on tab return, backs off to 5 min after 3 consecutive failures without showing banners, resets store and clears timer/listeners on logout or unmount |
| `AccountMenu` | none | none | reads `session` (`currentUser`) via `storeToRefs`, uses `useOpenMenu('account')` (shares single-open-menu state with `ItemActionsMenu` and `NotificationBell`), and calls `session.logout()` + `postsStore.clearMyPins()` + `notificationsStore.reset()` on Log out (navigating to `/`). Renders the `40×40` avatar `<button>` and a teleported right-aligned dropdown (`z-index: 950`) with display name + `@username`, `My profile` (`/profile`), `Settings` (`/settings`), divider, and red `Log out`; closes on Escape (restoring focus), outside click, scroll, route change, or item selection |
| `SideBar` | `isOpen: boolean` | `close` | reads route query (`?category=...`) and `session.isModerator` |
| `ModerationNav` | none | none | reads current route name to highlight active moderation tab (`Pending reports`, `Banned users`, `All content`, `Announcements`) |

## Home feed (`/`)

```
HomeView
├── People section       (shown only when searching and matchingUsers.length > 0)
├── SkeletonCard         (loading state)
├── StatePanel           (error with retry / empty state)
├── PostCard (v-for)     (Comments, Pin, and ... ItemActionsMenu -> Edit/Delete/Report modals)
└── Right sidebar        (Announcement from reports store + Community rules)
```

| Component | Props | Events | State owner |
|---|---|---|---|
| `HomeView` | none | none | `orderedPosts`, `matchingUsers`, `loading`, `error` in `posts` store (pinned posts appear first with a small "Pinned" label, filtered by `?category=` and `?q=`); `activePinnedAnnouncement` in `reports` store; local `sortOrder` |
| `PostCard` | `post: Post`, `showUnpin?: boolean`, `hidePin?: boolean`, `showPinnedBadge?: boolean`, `menuIdPrefix?: string` | `unpin(postId: number)`, `pinToggled(post: Post, pin: Pin \| null)`, `updated(post: Post)`, `deleted(postId: number)` | displays metadata line first (category pill, `displayName @username`, relative time with full-date tooltip, `Pinned`/`Closed` badge), title (`<h2>`), 3-line preview, `ImageCarousel` (`height = 480`) opening `ImageViewerModal` on click, bottom action bar (`Comments` + `SharePostButton`), and `ItemActionsMenu` when logged in. Text-only posts keep no media block |

## Post detail (`/posts/:id`)

```
PostDetailView
├── ItemActionsMenu      (on post header + on every comment)
├── useCommentThread     (composable: flattens replies depth-first into { comment, depth, replyToUsername } for a single v-for)
├── EditPostModal        (Edit own post)
├── EditCommentModal     (Edit own comment)
├── ConfirmDeleteModal   (Delete post -> returns home; Delete comment -> cascades replies)
└── ReportModal          (Report someone else's post or comment)
```

| Component / Composable | Props / Input | Events / Output | State owner |
|---|---|---|---|
| `PostDetailView` | none (reads `Number(route.params.id)`) | none | `currentPost`, `comments`, `loading`, `error` in `posts` store; displays `ImageCarousel` (`height = 560`) for post images and small thumbnail rows (up to 3) for comment/reply images (all opening the shared `ImageViewerModal`), warning banners for failed post/comment image uploads, `Pinned`/`Closed` badges, `ItemActionsMenu`, bottom action bar; local `ImagePicker` (`max = 3`) state for both comment box and reply box |
| `useCommentThread` | `comments: Ref<PostComment[]>` | `ComputedRef<ThreadedComment[]>` | Derived `computed` only (walks `parentId` links depth-first; rendered in one `v-for` with `:key="item.comment.id"`, indent capped at `Math.min(depth, 3)` and shows `↳ replying to @username`) |

## Create / Edit post (`/posts/new` & `/posts/:id/edit`)

| Component | Props | Events | State owner |
|---|---|---|---|
| `CreatePostView` | none (detects edit mode from `route.name` and `Number(route.params.id)`) | none | local form fields (`category`, `title`, `content`, `newFiles`, `existingImages`, `removedImageIds`, `submitted`, `submitting`, `submitError`). Uses `ImagePicker` (max 5). On Publish: creates post, then uploads images; if upload fails, navigates to `/posts/:id?imageUploadFailed=1` so the post is never lost |

## Profile (`/users/:id`, `/profile`)

| Component | Props | Events | State owner |
|---|---|---|---|
| `ProfileView` | none (reads `Number(route.params.id)`) | none | `user` (`displayName` + `@username`), `pinnedPosts` (most recently pinned first), `posts`, `commentCount`, `loading`, `error` in `profile` store. On own profile, allows unpinning from Pinned posts and syncs pins/edits/deletes live; on someone else's profile, renders pins and posts read-only with `hidePin` (no Pin buttons) |

## Settings (`/settings`, login required)

Protected by `router.beforeEach` checking `useSessionStore().isLoggedIn` (redirects guests to `/login?redirect=/settings`).

| Component | Props | Events | State owner |
|---|---|---|---|
| `SettingsView` | none | none | Loads `GET /users/me` via `session.loadAccountSettings()` with loading (`SkeletonCard`), error (`StatePanel` + Try again), and success states. Three separate local forms (no drafts): **Profile** (`displayName` 1–30, `@username` 3–20 lowercase with 400 ms debounced `checkUsernameAvailable` `aria-live="polite"` hint and `409` handling, updates `session.currentUser` live), **Password** (reuses `validatePassword` from `src/utils/validation.ts`, `400` under current password, clears fields on success without logging out), and **Phone number** (masked saved display + Remove number + `409` handling; never displayed on any other page) |

## Moderation (`/moderation*`, moderators only)

Protected by `router.beforeEach` checking `useSessionStore().isModerator` (redirects to `/?denied=1`).

| Component | Route | Props / Events | State owner |
|---|---|---|---|
| `ModerationView` | `/moderation` | none | `reports` store (stats, tabs, table, detail panel; displays `report.reason` and optional `report.details` as plain text with wrapping; dismiss & delete wired to API). Pending reports whose target author is not the signed-in moderator show a secondary `Warn author` button opening an `AppModal` with local `warnMessage` (5–300 trimmed chars, live counter, validation after first Send attempt, `Sending...` pending state, server errors inside dialog, discarded on Cancel/Escape); on success calls `reports.warnAuthor`, moves the report to `resolved`, and shows `"Warning sent."` |
| `ModerationBannedUsersView` | `/moderation/banned-users` | none | `reports.bannedUsers` (real DB via `GET /users/banned` and `PATCH /users/:id/unban`) + local search filter |
| `ModerationAllContentView` | `/moderation/content` | none | `reports` store (`allPosts`, `allComments`, `reports`) + local type/category/report filters |
| `ModerationAnnouncementsView` | `/moderation/announcements` | none | `reports.announcements` (UI preview, live-synced to Home feed) + local editor fields |

## Standalone auth & splash pages (`/splash`, `/login`, `/signup`)

| Component | Route | Props / Events | State owner |
|---|---|---|---|
| `SplashView` | `/splash` | none | local `progress` animation |
| `LoginView` | `/login` | none | local form inputs, validation errors, `showPassword`, `serverError` (UI preview for M3) |
| `SignUpView` | `/signup` | none | local form inputs, validation errors, password visibility toggles (UI preview for M3) |

## Not found (`/:pathMatch(.*)*`, 404 page)

| Component | Props | Events | State owner |
|---|---|---|---|
| `NotFoundView` | none | none | none. Renders `StatePanel` and a `RouterLink` back to `home`. |

## Menu matrix (`ItemActionsMenu`)

All items are computed in one place (`menuItems` inside `src/components/ItemActionsMenu.vue`). Guests (logged out) do not see the `...` button because all menu actions require authentication on the API.

| Screen / Location | Item & Viewer | `showPinOption` | Unique `menuId` | Items shown |
|---|---|---|---|---|
| Home board (`/`) | Own post (member or moderator) | `true` | `post-<id>` | `Pin to my board` / `Unpin`, `Edit`, `Delete` |
| Home board (`/`) | Other's post (member) | `true` | `post-<id>` | `Pin to my board` / `Unpin`, `Report` |
| Home board (`/`) | Other's post (moderator) | `true` | `post-<id>` | `Pin to my board` / `Unpin`, `Report`, `Delete` |
| Own profile (`/users/:myId`) — Pinned posts | Own pinned post | `true` (`isPinned: true`) | `pinned-post-<id>` | `Unpin`, `Edit`, `Delete` |
| Own profile (`/users/:myId`) — Pinned posts | Other's post I pinned (member) | `true` (`isPinned: true`) | `pinned-post-<id>` | `Unpin`, `Report` |
| Own profile (`/users/:myId`) — Pinned posts | Other's post I pinned (moderator) | `true` (`isPinned: true`) | `pinned-post-<id>` | `Unpin`, `Report`, `Delete` |
| Own profile (`/users/:myId`) — My posts | Own post | `true` | `post-<id>` | `Pin to my board` / `Unpin`, `Edit`, `Delete` |
| Someone else's profile (`/users/:id`) — Pinned posts | Their post (member) | `false` (`hidePin`) | `pinned-post-<id>` | `Report` |
| Someone else's profile (`/users/:id`) — Pinned posts | Their post (moderator) | `false` (`hidePin`) | `pinned-post-<id>` | `Report`, `Delete` |
| Someone else's profile (`/users/:id`) — Pinned posts | Viewer's own post they pinned | `false` (`hidePin`) | `pinned-post-<id>` | `Edit`, `Delete` |
| Someone else's profile (`/users/:id`) — Posts | Their post (member) | `false` (`hidePin`) | `post-<id>` | `Report` |
| Someone else's profile (`/users/:id`) — Posts | Their post (moderator) | `false` (`hidePin`) | `post-<id>` | `Report`, `Delete` |
| Post detail (`/posts/:id`) — Post header | Own post (member or moderator) | `true` | `post-<id>` | `Pin to my board` / `Unpin`, `Edit`, `Delete` |
| Post detail (`/posts/:id`) — Post header | Other's post (member) | `true` | `post-<id>` | `Pin to my board` / `Unpin`, `Report` |
| Post detail (`/posts/:id`) — Post header | Other's post (moderator) | `true` | `post-<id>` | `Pin to my board` / `Unpin`, `Report`, `Delete` |
| Post detail (`/posts/:id`) — Comment | Own comment (member or moderator) | `false` | `comment-<id>` | `Edit`, `Delete` |
| Post detail (`/posts/:id`) — Comment | Other's comment (member) | `false` | `comment-<id>` | `Report` |
| Post detail (`/posts/:id`) — Comment | Other's comment (moderator) | `false` | `comment-<id>` | `Report`, `Delete` |

## Why state lives where it does

- **In stores:** server data shared across pages (`posts`, `matchingUsers`, `comments`, `myPins`, `profile`, `reports`), `loading`/`error` flags, and `session` (`users`, `currentUser`, `role`, `isModerator`, needed by the router guard outside components).
- **In components (including edit/delete/report modals):** unsaved edit text, validation flags, `saving`/`deleting` flags, open/closed modal state, and search input are temporary UI state that belong only to the active screen. Keeping them local means there are no stale drafts left in a global store—Cancel or Escape throws unsaved changes away cleanly, and only a successful API save updates the Pinia store from the server response.
