# Milestone Checklists

## M0 Proposal (week 3)

- [x] PROPOSAL.md follows the template in Appendix A
- [x] Problem stated in two sentences; target users and at least 2 roles named
- [x] 6–10 user stories, with acceptance criteria for the 3 most important
- [x] MVP scope split into must-have and nice-to-have
- [x] Entity list with main attributes and relations; at least 3 entities
- [x] Chosen stretch feature named

### Explain: Which story did you cut from the MVP, and why?
I moved Story 2 (blocklist filters for users and topics), Story 8 (location tagging), Story 9 (admin announcement posts), and Story 10 (live chat and typing indicator) into nice-to-have.

**Why:** The main goal of the MVP is to get the core community board working so members can create and browse posts across Question, Help, Rent, and Sell, close or reopen help requests, manage their own content, pin favorite posts, and let moderators review reports. Features like live chat need harder real-time tools, blocklists make database queries more complex, and location tags or admin announcements are bonus features not strictly needed for the core board in a 14-week timeline.

---

## M1 Frontend prototype (week 5)

- [x] Wireframes (photo or tool) of the main screens in docs/
- [x] Vue 3 + TypeScript app created with Vite; strict mode on; ESLint passes
- [x] At least 4 routes, including a detail page with a route parameter
- [x] At least one form with client-side validation
- [x] A Pinia store and a service layer calling a mock API (json-server or local JSON)
- [x] Loading, empty and error states visible

### Explain: What state lives in the store and what stays inside a component? Why?

**In the Pinia store:**
- **Posts, comments, profile, and reports data plus `loading`/`error` flags (`usePostsStore`, `useProfileStore`, `useReportsStore`):** Multiple pages share this server data (for example, `CreatePostView` adds a post that `HomeView` displays, and `PostDetailView` loads `currentPost` and `comments`), so keeping it in stores preserves shared app state across page navigation.
- **Current user and role (`useSessionStore` — `currentUser`, `role`, `isModerator`):** The router guard in `src/router/index.ts` checks `useSessionStore().isModerator` before letting users open `/moderation`, and components like `AppHeader`, `SideBar`, `PostCard`, `CreatePostView`, and `ProfileView` all read the session. Since router guards run outside components, this must live in the store.

**Inside the component:**
- **Form inputs, validation flags, and submission errors (`CreatePostView` — `category`, `title`, `content`, `submitted`, `submitting`, `submitError`, plus `PostCard` edit/menu state):** What the user types into the form or edit box is temporary UI state. Once they submit the form or leave the page, that data is not needed anywhere else and can reset.
- **Search box text and mobile sidebar drawer toggle (`AppHeader` `search`, `App.vue` `isMobileNavOpen`):** What is currently typed in the search box and whether the mobile drawer is open only affect the local UI, while actual filtering is driven by the URL route query (`?category=` and `?q=`).

---

## M2 Backend API (week 7)

- [x] API contract and ERD are documented in `docs/`
- [x] NestJS resource modules use Prisma-backed services and validated DTOs
- [x] Prisma schema, initial migration, seed script, Docker Compose file, and `.env.example` are present; migration and seed verified on a fresh database
- [x] README documents database setup, migration, seeding, and starting the API
- [x] Backend build and lint pass; 5 API e2e checks pass
- [x] Re-run the documented HTTP status-code checks against the live PostgreSQL-backed API
- [x] Push the M2 branch, merge the PR, and create/push the `m2` tag

### Explain: Where are the many-side foreign keys, and why is Pin a join table?

Each post has one author, but a user can write many posts, so `Post.userId` stores the foreign key on the many side. A user can pin many posts and each post can be pinned by many users, so `Pin` stores each user-post pair; its unique constraint prevents the same user from pinning the same post twice.

---

## M3 Integrated app (week 9)

- [x] Frontend calls the real API; the mock (`json-server`) is gone
- [x] Registration, login, logout; passwords hashed with `argon2`
- [x] Guards on the API for authentication (`JwtAuthGuard`), roles (`RolesGuard`), and ownership (`403 Forbidden`)
- [x] Route guards in Vue (`requiresAuth`, `moderatorOnly`); the UI hides actions a guest or member cannot do
- [x] Security checklist from week 9 run on the app; findings fixed and documented in `docs/security-checklist.md`
- [ ] 3-minute demo in the practice session

### Explain: Where is the token stored in the browser, and what attack does that choice protect against or expose?

The JWT is stored in `localStorage` under the key `jomnouy-token` in `src/stores/session.ts` and sent manually in the `Authorization: Bearer <token>` header by `src/api/http.ts`.

- **What it protects against (CSRF):** Because the browser never automatically attaches `localStorage` values to cross-site requests the way it sends cookies, another malicious website cannot trick the browser into submitting authenticated requests on the user's behalf.
- **What it exposes (XSS):** Any JavaScript running on the page can read `localStorage`. If an attacker ever injected a script via Cross-Site Scripting (XSS), they could steal the token until it expires (1 hour). To limit that risk, Vue automatically escapes user text in templates, we never render user content with `v-html`, and the backend sets security headers with `helmet()`.
- **Alternative trade-off:** Moving the token into an `HttpOnly` cookie would hide it from JavaScript (protecting against XSS token theft), but would require CSRF protection (`SameSite` cookie attributes or CSRF tokens).

---

## M4 Feature complete (week 12)

- [x] Every MVP user story works end to end (categories, open/close status, edit/delete own content, moderation reports + ban/unban users, single-image upload on posts, pinned posts)
- [x] Stretch feature implemented (search, category filter, server-side pagination `{ items, total, page, pageSize }`, and post image upload)
- [x] Unit tests for core services (`backend`: 68 tests), real-DB Supertest E2E tests (`backend`: 9 tests), Vue component tests (`jomnouy`: 10 tests), and Playwright browser E2E suite (`e2e/`: 7 tests including 2 auth setups)
- [x] Swagger documentation available at `http://localhost:3000/docs` (with Bearer auth)
- [x] `.env` startup validation (`@nestjs/config`), concise request logger (no bodies/tokens), and global Prisma exception filter (`P2002` → `409`, `P2025` → `404`, `P2003` → `409`)

### Explain: Pick one test. What bug would it catch?

In `backend/src/posts/posts.service.spec.ts`, the test **"rejects a fake PNG image (text bytes) with 400"** passes a file named `photo.png` with `mimetype: 'image/png'`, but its buffer contains plain text (`"this is not a real image"`).

It catches the bug where an upload endpoint trusts the client's filename extension or `Content-Type` header instead of checking the real file magic bytes via `file-type`. Without that check, an attacker could rename an HTML or script file to `.png` and upload it to `/uploads/`.
