# Final Read-Only Audit (`FINAL_AUDIT_1.md`)

**Role:** Strict grader (read-only audit against `Project_Guideline.pdf`, `jomnouy/docs/ChivInthera_proposal.md`, `jomnouy/docs/MILESTONES.md`, and teacher feedback).
**Audit date:** 2026-12-28
**Branch / HEAD:** `main` at `89f55197` (**plus large uncommitted working tree** across Stages 1–3, UI restyle, and Stages B–D — see Blockers).
**Files edited during audit:** Only this report (`jomnouy/docs/FINAL_AUDIT_1.md`). No source, config, test, or git state was changed.

---

## Executive Summary of Live Verification Commands

| Command | Directory | Result |
|---|---|---|
| `npm run lint` (`oxlint --type-aware`) | `backend/` | **PASS** — `0 warnings, 0 errors` (72 files, 400ms) |
| `npm test` (`vitest run`) | `backend/` | **PASS** — `11/11` files, **`90/90` tests** (`2.96s`) |
| `npm run test:cov` (`vitest run --coverage`) | `backend/` | **PASS** — `90/90` tests; `All files` **`86.85%` lines**; every `*.service.ts` **≥ 92.3% lines** |
| `npm run test:e2e` (Supertest on `jomnouy_test`) | `backend/` | **PASS** — `[e2e] Using database: jomnouy_test`; **`16/16` tests** (`7.28s`) |
| `npm run check` (`vue-tsc` + `oxlint` + `eslint`) | `jomnouy/` | **PASS** — `0 warnings, 0 errors` (69 files) |
| `npm run build` | `jomnouy/` | **PASS** — `111 modules transformed` (`475ms`) |
| `npm test` (`vitest run`) | `jomnouy/` | **PASS** — `11/11` files, **`49/49` tests** (`3.51s`) |
| `npm test` (Playwright on `jomnouy_e2e`) | `e2e/` | **PASS** — **`32 passed`** (`19.7s`), `0` failed/flaky/skipped |
| `npx playwright test --repeat-each=3 --workers=4` | `e2e/` | **PASS** — **`90 passed`** (`33.6s`), `0` failed/flaky/skipped |
| `npm audit` / `npm audit --omit=dev` | `backend/` | Total: **11** (4 low, 1 mod, 6 high, 0 crit). **Prod only: 4 high** (0 crit) |
| `npm audit` / `npm audit --omit=dev` | `jomnouy/` | Total: **6** (0 low, 6 mod, 0 high, 0 crit). **Prod only: 0 vulnerabilities** |

*(Commands run in the immediately preceding Stage D turn for `jomnouy/` and `e2e/` are cited directly from their real output above; `backend/` lint, unit tests, coverage, E2E, and both `npm audit` commands were run during this audit.)*

---

## 1. Section A — Must-Have Table from the Guideline

| # | Area | Verdict | Evidence (`file:line` / command output) |
|---|---|---|---|
| 1 | **Data model** (≥ 3 related entities, 1-to-many, Prisma migrations, seed from empty DB) | **PASS** | `backend/prisma/schema.prisma:33-171` defines **8 models** (`User`, `Post`, `PostImage`, `Comment`, `CommentImage`, `Report`, `Pin`, `Notification`) with 1-N relations (`User→Post`, `Post→PostImage`, `Post→Comment`, `Comment→Comment` self-relation, `Comment→CommentImage`, `User→Report`, `User→Notification`) and N-N join table `Pin` (`@@unique([userId, postId])`). **11 migrations** in `backend/prisma/migrations/` (including 4 new uncommitted migrations: `post_images`, `comment_images`, `drop_post_image_url`, `notifications`). Seed script `backend/prisma/seed.ts:29-167` reads `jomnouy/db.json`, truncates atomically, seeds all core tables, copies `seed-images/`, and resets sequences. |
| 2 | **CRUD through REST API** | **PASS** | Entity matrix directly below. Every resource supports every operation that makes sense for the domain. |
| 3 | **Users** (register/login, hashed passwords, never plain text or returned) | **PASS** | `backend/src/auth/auth.controller.ts:25-37` (`POST /auth/register`, `POST /auth/login`); `backend/src/auth/auth.service.ts:55` hashes passwords with **`argon2`** (`argon2.hash(dto.password)`, library default cost — `argon2id`, version `0x13`, `memoryCost=65536 KiB`, `timeCost=3`, `parallelism=4`; **custom cost options are not overridden in code**). Verified with `argon2.verify` (`auth.service.ts:108`, `users.service.ts:301`). `PUBLIC_USER_SELECT` (`auth.service.ts:23-28`) and `USER_PUBLIC_SELECT` (`users.service.ts:16-21`) never select `passwordHash`, `email`, or `phone`. `USER_ME_SELECT` (`users.service.ts:24-30`) adds `phone` only on `/users/me`. |
| 4 | **Authorisation** (≥ 2 roles + ownership checks) | **PASS** | Roles: `member`, `moderator` (`schema.prisma:10-13`). Global `JwtAuthGuard` (`backend/src/auth/jwt-auth.guard.ts:17-60`) checks Bearer JWT signature/expiry (`HS256`), DB existence, and `isBanned` (live `403`). `RolesGuard` (`backend/src/auth/roles.ts:17-30`) enforces `@Roles(['moderator'])`. Complete non-public route table below. |
| 5 | **Validation** (client + server `ValidationPipe` with whitelist; `400` clear message) | **PASS** | Server: `backend/src/setup.ts:46-52` registers global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`. DTOs validate all inputs (e.g., `create-post.dto.ts`, `create-report.dto.ts`, `warn-report.dto.ts`, `update-me.dto.ts`). Verified in `backend` E2E (`16/16`) and `AUDIT.md` Checks 2–3 (`role`/`userId` spoof rejected with `400`). Client: `CreatePostView.vue`, `EditPostModal.vue`, `EditCommentModal.vue`, `ReportModal.vue`, `ModerationView.vue` (Warn author), `SettingsView.vue`, `LoginView.vue`, `SignUpView.vue` show field-level messages under inputs after submit. |
| 6 | **API design** (resource URLs, methods, status codes, uniform JSON errors, Swagger `/docs`) | **PASS** *(live `/docs` click-through: UNVERIFIED this turn)* | Uniform error JSON `{ statusCode, error, message }` enforced by `backend/src/common/filters/http-exception.filter.ts:36-40` and `prisma-exception.filter.ts:41` (`P2002→409`, `P2025→404`, `P2003→409`, `413 Payload Too Large`, generic `500`). Swagger mounted at `/docs` via `SwaggerModule.setup('docs', app, document)` (`backend/src/setup.ts:67-79`, controllable via `SWAGGER_ENABLED`, default `true`), `.addBearerAuth()` configured. Every non-public route carries `@ApiBearerAuth()`. Note: `POST /posts/:id/image` and `POST /comments/:id/image` remain as deprecated aliases. |
| 7 | **Frontend** (Vue 3 + TS strict, routing, Pinia, route guards, loading/empty/error states) | **PASS** *(minor state gap on `ModerationAllContentView` pagination / `ModerationAnnouncementsView` UI-only)* | Vue `3.5.42`, Pinia `4.0.3`, Vue Router `5.3.1`, TS `~6.0.0` with `noUncheckedIndexedAccess: true` (`jomnouy/tsconfig.app.json:6`). **5 Pinia stores**: `session`, `posts`, `profile`, `reports`, `notifications`. Route guards in `jomnouy/src/router/index.ts:116-130` (`requiresAuth`, `moderatorOnly`, guest-only redirect on `/login` & `/signup`). Page-by-page state audit table below. |
| 8 | **Tests** (unit + e2e, real counts, service coverage) | **PASS** | `backend/` unit: **11 files, 90 tests** (all services ≥ 92.3% lines; see coverage table below). `backend/` Supertest E2E (`jomnouy_test`): **16/16 passed**. `jomnouy/` Vitest + `@vue/test-utils`: **11 files, 49 tests**. `e2e/` Playwright (`jomnouy_e2e`): **32/32 passed** (`19.7s`), **`--repeat-each=3 --workers=4`: 90/90 passed** (`33.6s`). |
| 9 | **Security** (env secrets not committed, CORS, SQLi, XSS, helmet, rate limit, no stack traces, `npm audit`) | **PARTIAL** *(dev/prisma advisories documented; `SideBar.vue:163` hardcoded `v-html`; shadow ref note)* | `JWT_SECRET` required (≥ 32 chars, no fallback, `HS256` pinned, `1h` expiry) in `backend/src/auth/jwt-options.ts:5-18` & `env.validation.ts:30-33`. `.env` not tracked on `main` (`git log main -- "backend/.env"` empty; note: local Antigravity shadow refs `refs/agents/...` contain old snapshots — not on `origin`). CORS restricted to `WEB_ORIGIN` (`setup.ts:59-63`). **Zero** `$queryRaw`/`$executeRaw` in `backend/src/` (only static `TRUNCATE` & `setval` in `prisma/seed.ts:37,151`). **One** `v-html` in `jomnouy/src/components/SideBar.vue:163` (static hardcoded SVG icons only — never user data). `helmet` enabled (`setup.ts:29-33`). `ThrottlerGuard` (`5/min` default) on `/auth/register` & `/auth/login` (`auth.controller.ts:26,33`, `auth.module.ts:16-23`). Generic `500` with no stack traces (`http-exception.filter.ts:32-34`). `backend` `npm audit --omit=dev`: **4 high** (`effect`/`prisma` — documented in `AUDIT.md`); `jomnouy` prod: **0**. |
| 10 | **Deployment** (`docker-compose.yml` full stack, Dockerfiles, Nginx, HTTPS, CI workflow) | **MISSING** *(expected for M5, not yet due)* | Only `backend/docker-compose.yml:1-16` exists (starts PostgreSQL 16 only). **No** root `docker-compose.yml`, **no** `Dockerfile` (frontend or backend), **no** Nginx config, **no** HTTPS config/plan, **no** `.github/workflows/ci.yml`. |
| 11 | **Documentation** (README setup, architecture, env vars, test accounts, Swagger, test commands) | **PARTIAL** | Split across `jomnouy/README.md` and `backend/README.md` (no root `README.md`). Missing: **architecture diagram** (neither README has one), **screenshots** (Guideline Appendix B), **`jomnouy/` `VITE_NOTIFICATION_POLL_MS` env var table**, and **root-level `PROPOSAL.md` / `MILESTONES.md`**. All commands in both READMEs (`db:up`, `db:seed`, `start:dev`, `test`, `test:cov`, `test:e2e`, `check`, `build`, `db:studio`, `test:ui`, `report`) exist in their respective `package.json`. Note: `jomnouy/README.md:32-39` references `backend/` test commands correctly, and both list all 3 demo accounts (`dara`, `sophea`, `moderator`). `jomnouy/README.md:62-75` omits `/notifications` bell behavior, `/splash`, `/moderation/content`, and `/moderation/announcements`. |

### A.2 — CRUD Matrix per Entity

| Entity | Create | Read | Update | Delete | Missing & Reason |
|---|---|---|---|---|---|
| `User` | `POST /auth/register` | `GET /users`, `GET /users/:id`, `GET /users/me`, `GET /users/banned` (mod), `GET /auth/me` | `PATCH /users/me`, `PATCH /users/me/password`, `PATCH /users/:id/ban` (mod), `PATCH /users/:id/unban` (mod) | None | Account deletion intentionally omitted (preserves referential history / not in MVP stories). |
| `Post` | `POST /posts` | `GET /posts` (paginated, search, category), `GET /posts/:id` | `PATCH /posts/:id` (owner only) | `DELETE /posts/:id` (owner or mod) | Complete. |
| `PostImage` | `POST /posts/:id/images` (owner, max 5) | Embedded in `GET /posts` & `GET /posts/:id` | None (replace via delete + upload) | `DELETE /posts/:id/images/:imageId` (owner) | No `PATCH` — image URLs/files are immutable once stored. |
| `Comment` | `POST /comments` | `GET /comments?postId=` (cap 500), `GET /comments/:id` | `PATCH /comments/:id` (owner only) | `DELETE /comments/:id` (owner or mod, cascades replies) | Complete. |
| `CommentImage` | `POST /comments/:id/images` (owner, max 3) | Embedded in `GET /comments` & `GET /comments/:id` | None (replace via delete + upload) | `DELETE /comments/:id/images/:imageId` (owner) | No `PATCH` — immutable uploaded files. |
| `Report` | `POST /reports` (any logged-in user) | `GET /reports` (paginated, mod), `GET /reports/:id` (mod) | `PATCH /reports/:id` (mod), `POST /reports/:id/warn` (mod, resolves) | `DELETE /reports/:id` (mod) | Complete. |
| `Pin` | `POST /pins` (self) | `GET /pins?userId=` (cap 500) | None | `DELETE /pins/:id` (owner) | No `PATCH` — join table link is either present or removed. |
| `Notification` | Created server-side in `CommentsService.create` & `ReportsService.warn` | `GET /notifications` (paginated, self), `GET /notifications/unread-count` (self) | `PATCH /notifications/read-all` (self), `PATCH /notifications/:id/read` (self) | `DELETE /notifications/:id` (self) | No client `POST` — users must never forge notifications or warnings. |

### A.4 — Complete Non-Public Route & Guard Table

| Method | Path | Who may call it | Guard / Decorator | Swagger `@ApiBearerAuth` |
|---|---|---|---|---|
| `GET` | `/auth/me` | Logged-in (not banned) | `@UseGuards(JwtAuthGuard)` (`auth.controller.ts:42`) | Yes |
| `GET` | `/users/me` | Self (JWT) | `@UseGuards(JwtAuthGuard)` (`users.controller.ts:34`) | Yes |
| `PATCH` | `/users/me` | Self (JWT) | `@UseGuards(JwtAuthGuard)` (`users.controller.ts:41`) | Yes |
| `PATCH` | `/users/me/password` | Self (JWT) | `@UseGuards(JwtAuthGuard)` (`users.controller.ts:48`) | Yes |
| `GET` | `/users/username-available` | Logged-in | `@UseGuards(JwtAuthGuard)` (`users.controller.ts:59`) | Yes |
| `GET` | `/users/banned` | Moderator only | `@UseGuards(JwtAuthGuard, RolesGuard)`, `@Roles(['moderator'])` (`users.controller.ts:69-70`) | Yes |
| `PATCH` | `/users/:id/ban` | Moderator only | `@UseGuards(JwtAuthGuard, RolesGuard)`, `@Roles(['moderator'])` (`users.controller.ts:77-78`) | Yes |
| `PATCH` | `/users/:id/unban` | Moderator only | `@UseGuards(JwtAuthGuard, RolesGuard)`, `@Roles(['moderator'])` (`users.controller.ts:89-90`) | Yes |
| `POST` | `/posts` | Logged-in | `@UseGuards(JwtAuthGuard)` (`posts.controller.ts:57`) | Yes |
| `PATCH` | `/posts/:id` | Owner only (`403` for mod) | `@UseGuards(JwtAuthGuard)` + service check (`posts.service.ts:138`) | Yes |
| `POST` | `/posts/:id/images` | Owner only | `@UseGuards(JwtAuthGuard)` + service check (`posts.service.ts:175`) | Yes |
| `DELETE` | `/posts/:id/images/:imageId` | Owner only | `@UseGuards(JwtAuthGuard)` + service check (`posts.service.ts:245`) | Yes |
| `POST` | `/posts/:id/image` *(deprecated)* | Owner only | `@UseGuards(JwtAuthGuard)` + delegates to `addImages` | Yes |
| `DELETE` | `/posts/:id` | Owner or moderator | `@UseGuards(JwtAuthGuard)` + service check (`posts.service.ts:272`) | Yes |
| `POST` | `/comments` | Logged-in | `@UseGuards(JwtAuthGuard)` (`comments.controller.ts:57`) | Yes |
| `PATCH` | `/comments/:id` | Owner only (`403` for mod) | `@UseGuards(JwtAuthGuard)` + service check (`comments.service.ts:154`) | Yes |
| `POST` | `/comments/:id/images` | Owner only (`403` for mod) | `@UseGuards(JwtAuthGuard)` + service check (`comments.service.ts:189`) | Yes |
| `DELETE` | `/comments/:id/images/:imageId` | Owner only (`403` for mod) | `@UseGuards(JwtAuthGuard)` + service check (`comments.service.ts:264`) | Yes |
| `POST` | `/comments/:id/image` *(deprecated)* | Owner only | `@UseGuards(JwtAuthGuard)` + delegates to `addImages` | Yes |
| `DELETE` | `/comments/:id` | Owner or moderator | `@UseGuards(JwtAuthGuard)` + service check (`comments.service.ts:294`) | Yes |
| `GET` | `/reports` | Moderator only | `@UseGuards(JwtAuthGuard, RolesGuard)`, `@Roles(['moderator'])` (`reports.controller.ts:34-35`) | Yes (class) |
| `GET` | `/reports/:id` | Moderator only | `@UseGuards(JwtAuthGuard, RolesGuard)`, `@Roles(['moderator'])` (`reports.controller.ts:41-42`) | Yes (class) |
| `POST` | `/reports` | Logged-in | `@UseGuards(JwtAuthGuard)` (`reports.controller.ts:49`) | Yes (class) |
| `PATCH` | `/reports/:id` | Moderator only | `@UseGuards(JwtAuthGuard, RolesGuard)`, `@Roles(['moderator'])` (`reports.controller.ts:55-56`) | Yes (class) |
| `POST` | `/reports/:id/warn` | Moderator only | `@UseGuards(JwtAuthGuard, RolesGuard)`, `@Roles(['moderator'])` (`reports.controller.ts:68-69`) | Yes (class) |
| `DELETE` | `/reports/:id` | Moderator only | `@UseGuards(JwtAuthGuard, RolesGuard)`, `@Roles(['moderator'])` (`reports.controller.ts:79-80`) | Yes (class) |
| `POST` | `/pins` | Logged-in | `@UseGuards(JwtAuthGuard)` (`pins.controller.ts:34`) | Yes |
| `DELETE` | `/pins/:id` | Owner only | `@UseGuards(JwtAuthGuard)` + service check (`pins.service.ts:95`) | Yes |
| `GET` | `/notifications` | Self (JWT) | `@UseGuards(JwtAuthGuard)` (class, `notifications.controller.ts:22`) | Yes (class) |
| `GET` | `/notifications/unread-count` | Self (JWT) | `@UseGuards(JwtAuthGuard)` (class) | Yes (class) |
| `PATCH` | `/notifications/read-all` | Self (JWT) | `@UseGuards(JwtAuthGuard)` (class) | Yes (class) |
| `PATCH` | `/notifications/:id/read` | Self (`404` otherwise) | `@UseGuards(JwtAuthGuard)` + `where: { id, userId }` (`notifications.service.ts:106`) | Yes (class) |
| `DELETE` | `/notifications/:id` | Self (`404` otherwise) | `@UseGuards(JwtAuthGuard)` + `deleteMany({ where: { id, userId } })` (`notifications.service.ts:124`) | Yes (class) |

*(Public read routes: `GET /posts`, `GET /posts/:id`, `GET /comments`, `GET /comments/:id`, `GET /users`, `GET /users/:id`, `GET /pins`; throttled public auth routes: `POST /auth/register`, `POST /auth/login`.)*

### A.7 — Frontend Page States Audit

| View / Route | Loading | Empty | Error (+ retry) | Notes |
|---|---|---|---|---|
| `HomeView` (`/`) | `SkeletonCard` × 3 | `StatePanel` ("No posts found") | `StatePanel` ("Try again") | Complete. |
| `PostDetailView` (`/posts/:id`) | `SkeletonCard` | "No comments yet." | `StatePanel` ("Try again") | Complete. |
| `ProfileView` (`/users/:id`, `/profile`) | `SkeletonCard` × 2 | `StatePanel` for pins & posts | `StatePanel` ("Try again") | Complete. |
| `CreatePostView` (`/posts/new`, `/posts/:id/edit`) | `SkeletonCard` (edit mode) | N/A (form) | `StatePanel` (edit mode) + inline submit error | Complete. |
| `SettingsView` (`/settings`) | `SkeletonCard` | N/A (3 forms) | `StatePanel` ("Try again") + per-form errors | Complete. |
| `ModerationView` (`/moderation`) | `SkeletonCard` × 2 | `StatePanel` (`No ${tab} reports`) | `StatePanel` ("Try again") + modal errors | Complete. |
| `ModerationBannedUsersView` (`/moderation/banned-users`) | `SkeletonCard` × 2 | `StatePanel` ("No banned users found") | `StatePanel` ("Try again") | Complete. |
| `ModerationAllContentView` (`/moderation/content`) | `SkeletonCard` × 2 | `StatePanel` ("No matching content") | `StatePanel` ("Try again") | **No pagination** (loads max 50 posts). |
| `ModerationAnnouncementsView` (`/moderation/announcements`) | N/A (in-memory mock) | `StatePanel` ("No announcements yet") | N/A (no API) | **UI preview only** — resets on reload. |
| `NotificationBell` (header panel) | `"Loading notifications..."` | `"You're all caught up."` | Error text + `"Try again"` | Complete. |
| `LoginView` / `SignUpView` / `SplashView` / `NotFoundView` | Button `"Logging in..."` etc. | N/A | Inline form / alert errors | Static/auth pages; `SplashView` is unlinked. |

### A.8 — Backend Service Coverage (`npm run test:cov`)

| Service File | % Stmts | % Branch | % Funcs | % Lines | Uncovered Lines |
|---|---|---|---|---|---|
| `notifications.service.ts` | 100 | 71.42 | 100 | **100** | 49–64 (branch) |
| `comments.service.ts` | 97.08 | 84.84 | 100 | **97.93** | 191, 263 |
| `posts.service.ts` | 97.77 | 74.24 | 100 | **97.70** | 174, 244 |
| `auth.service.ts` | 96.15 | 92.85 | 100 | **96.00** | 110 |
| `pins.service.ts` | 95.83 | 83.33 | 100 | **95.83** | 84 |
| `users.service.ts` | 94.31 | 83.95 | 100 | **95.29** | 214, 266, 276, 303 |
| `reports.service.ts` | 92.30 | 89.28 | 100 | **92.30** | 145, 157–161 |
| *Other low files:* `http-exception.filter.ts` | 7.40 | 0 | 0 | **7.40** | 14–60 |
| *Other low files:* `image-storage.ts` | 68.75 | 76.92 | 50 | **70.00** | 56, 72–82 |
| **All files** | **86.58** | **75.57** | **89.00** | **86.85** | — |

---

## Section B — Stretch Feature

You actually implemented **TWO** guideline stretch features (both exceeding the requirement):

1. **Primary (named in Proposal): Search, filter, and server-side pagination.**
   - **API:** `GET /posts?category=&q=&page=&pageSize=` (`posts.service.ts:52-97`) uses `prisma.$transaction([findMany, count])` with deterministic tie-breaker `{ id: 'asc' }`, returning `{ items, total, page, pageSize }`. `GET /reports`, `GET /users` (no `q`), `GET /users/banned`, and `GET /notifications` follow the same pattern.
   - **UI:** `HomeView.vue` keeps `?category=`, `?q=`, and `?page=` in the URL with `PaginationControls.vue`.
   - **Proposal mismatch:** The proposal (`ChivInthera_proposal.md:41`) described **infinite scroll** ("When a user scrolls to the bottom of the feed, the next 10 posts will automatically load"), whereas the implemented app uses **explicit Previous/Next pagination**. This is cleaner and easier to explain/bookmark, so update the proposal wording (see Section F).
   - **Proven end to end:** Playwright `jomnouy.spec.ts:18` ("home board paginates posts without depending on total count") passed **3/3** in the repeat run; backend Supertest E2E passed.

2. **Secondary (also implemented end to end): Multi-image file upload (posts max 5, comments max 3).**
   - **Rules enforced server-side (`backend/src/posts/image-storage.ts:1-86`):** magic-byte check via `fileTypeFromBuffer` (PNG, JPEG, WebP only — SVG/fake PNG refused), random UUID filename (client name never trusted), `MAX_IMAGE_MB=5` (`413` over limit), batch validated before disk write, orphan cleanup on DB failure/delete/cascade.
   - **UI:** `ImagePicker.vue`, `ImageCarousel.vue`, `ImageViewerModal.vue`, two-step save in `CreatePostView.vue`, `EditPostModal.vue`, `EditCommentModal.vue`.
   - **Proven end to end:** Playwright `images.spec.ts` (3 tests: create 3 images + viewer Next + refuse 6th; edit Cancel keeps / Save removes + non-owner cannot see Edit; comment image thumbnail) passed **3/3** in the repeat run.

*(Allowed extra: In-app notifications via polling only — no WebSockets, email, or push.)*

---

## Section C — Milestones & Repository Structure

### C.1 — Milestone Checklists & Git Tags

| Milestone | Checklist Verdict | `MILESTONES.md` "Explain" answer | Git Tag (local & origin) |
|---|---|---|---|
| **M0 Proposal (w3)** | **PARTIAL** — `ChivInthera_proposal.md` follows Appendix A (problem, 2 roles, 10 stories, acceptance criteria for Stories 1, 4, 5, MVP split, entities, stretch feature). **Missing `m0` tag** and file is at `jomnouy/docs/ChivInthera_proposal.md` instead of root `PROPOSAL.md`. | **PASS** — Explains cutting Stories 2, 8, 9, 10 (`MILESTONES.md:13-16`). Matches proposal. | **MISSING** (`m0` does not exist locally or on `origin`). |
| **M1 Frontend prototype (w5)** | **PASS** — 14 wireframes in `jomnouy/docs/wireframes/`, Vue 3 + TS strict + ESLint, 4+ routes, validated forms, Pinia stores, loading/empty/error states. | **PASS** — Store vs component state (`MILESTONES.md:29-39`). Matches code. | **PASS** — `m1` → `5122a4a6` (local = origin, PR #6). |
| **M2 Backend API (w7)** | **PASS** — `api-contract.md` + `erd.md`, NestJS modules, Prisma schema/migrations/seed, Docker Postgres, CRUD + validation + status codes. | **PASS** — 1-N FK placement & `Pin` join table (`MILESTONES.md:54-56`). Matches schema. | **PASS** — `m2` → `71d95c24` (local = origin, PR #7). |
| **M3 Integrated app (w9)** | **PASS** *(checkbox for 3-min live demo left unchecked in `MILESTONES.md:67`)* — Real API (no `json-server`), `argon2` hashing, guards, Vue route guards, `security-checklist.md` + `AUDIT.md`. | **PASS** — `localStorage` CSRF vs XSS trade-off (`MILESTONES.md:69-75`). Matches `session.ts:13`. | **PASS** — `m3` → `2c6aa8f3` (local = origin, PR #9). |
| **M4 Feature complete (w12)** | **PASS — STALE NUMBERS!** All MVP stories + stretch features + unit/E2E/Playwright + Swagger work. **However**, `MILESTONES.md:83` still lists old counts (`backend`: 68 unit / 9 e2e, `jomnouy`: 10, `e2e`: 7) instead of today's **90 / 16 / 49 / 32** and still says "single-image upload". Also **many post-M4 features are still uncommitted on `main`**! | **PASS** — Picks fake-PNG test in `posts.service.spec.ts` (`MILESTONES.md:87-91`). Matches real code. | **PASS** — `m4` → `cdfb864f` (local = origin, PR #10). |
| **M5 Deployed (w14)** | **MISSING** (upcoming milestone) — No Dockerfiles, no full-stack `docker-compose.yml`, no HTTPS/Nginx, no `.github/workflows/ci.yml`, no root README. | **MISSING** (section not yet added to `MILESTONES.md`). | **MISSING** (expected). |

### C.2 — Suggested Structure vs Actual Locations

| Guideline expects | Actual location in repo | Status |
|---|---|---|
| `web/` | `jomnouy/` | Renamed (acceptable if explained) |
| `api/` (with `prisma/`) | `backend/` (with `prisma/`) | Renamed (acceptable if explained) |
| `docs/` (wireframes, ERD, API contract) | `jomnouy/docs/` | Nested under frontend folder |
| `PROPOSAL.md` (repo root) | `jomnouy/docs/ChivInthera_proposal.md` | **Misplaced** (guideline Appendix A expects root) |
| `MILESTONES.md` (repo root) | `jomnouy/docs/MILESTONES.md` | **Misplaced** (guideline expects root) |
| `README.md` (repo root) | Split into `jomnouy/README.md` & `backend/README.md` | **Missing at repo root** |
| `docker-compose.yml` (repo root, full stack) | `backend/docker-compose.yml` (PostgreSQL only) | **Gap for M5** |
| `.github/workflows/ci.yml` | None | **Gap for M5** |
| *(extra)* | `e2e/` (Playwright suite) | Great addition |

---

## Section D — Repository Rules

| Rule | Verdict | Evidence |
|---|---|---|
| **Steady Git history** | **PASS** | 32 commits across 8 active weeks (`2026-W43`: 3, `W44`: 6, `W46`: 12, `W47`: 1, `W49`: 2, `W50`: 3, `W51`: 2, `W52`: 3) with PR merges #1–#10 and descriptive messages. **Warning:** current working tree has **~80 modified/untracked files uncommitted** on top of `89f55197`! |
| **`.env` ignored & `.env.example` present** | **PASS** | `backend/.env` is untracked (`git ls-files` clean). `backend/.env.example` (tracked) and `jomnouy/.env.example` (newly created, untracked) both exist with placeholders only. |
| **No secret ever committed** | **PASS on `main`/`origin`** *(local shadow ref note)* | `git log main --full-history -- "backend/.env" "jomnouy/.env" ".env"` returned **empty**. `git log -p --no-textconv --all -S "JWT_SECRET=" -- "*.ts" "*.js" "*.vue" "*.json" "*.yml"` returned **empty**. Two local-only Antigravity checkpoint refs (`refs/agents/c31cd9f5-.../turn/10` and `turn/11`) contain historical snapshots of `backend/.env` — not reachable from any branch, tag, or `origin`, and should never be pushed. |
| **Repository access** | **UNVERIFIED** | Remote is `https://github.com/chiv-int/The-Jomnouy-Project`; visibility/collaborator status cannot be verified offline. |
| **Different domain from campus events** | **PASS** | Localized community Q&A, help, rent, and sell board (`Jomnouy`). |
| **Stray files in repo** | **PARTIAL** | `git ls-files` is clean (zero `.env`, `node_modules`, `dist`, `coverage`, `uploads`, `playwright/.auth`, `.docx`, `.pdf`). However, **untracked local files** sit in the repo folder: `guideline_extracted.txt`, `Jomnouy-week5-summary.md`, `backend/coverage/`. Move personal notes/extracts outside the folder before final freeze. |

---

## Section E — Teacher's Rules & Feedback

### E.1 — "A Board, Not a Social Network" Scan
Regex scan across `backend/src/` and `jomnouy/src/` for `follow(s/er/ing)`, `like(s/d)`, `(up/down)vote`, `chat`, `online`, `recommend(ed/ation)`, `direct message`, `push notification`, `socket.io`, `WebSocket`:
- **0 social-network features found!** The only 3 regex hits were plain English comments (`session.ts:25` "like phone", `LoginView.vue:29` "like //evil.com", `PostDetailView.vue:150` "link like /posts/3#comment-12").
- **0 WebSockets / push notifications / email notifications.** In-app notifications (`COMMENT_ON_POST`, `REPLY_TO_COMMENT`, `WARNING`) use HTTP polling only (`useNotificationPolling.ts`).
- **PASS.**

### E.2 — Specific Teacher Design Feedback
| Requirement | Verdict | Evidence |
|---|---|---|
| Per-user pins use a join table | **PASS** | `Pin` model (`schema.prisma:136-145`) with `@@unique([userId, postId])`. |
| Reports use two nullable FKs (`postId`, `commentId`) | **PASS** | `Report` model (`schema.prisma:122-125`), XOR enforced in `reports.service.ts:62-68`. |
| Post images exist | **PASS** | `PostImage` (`schema.prisma:72-81`) + `CommentImage` (`schema.prisma:103-112`), max 5 / max 3. |
| Acceptance criteria (testable) for 3 most important stories in proposal | **PASS** | `ChivInthera_proposal.md:22-24` has "Accepted when" for Stories 1, 4, and 5. |

### E.3 — Explainable Code & Dead / Legacy Code
| File / Item | Finding | Simpler alternative / Action |
|---|---|---|
| `backend/prisma/schema.prisma:95` & `comments.service.ts:43-50` | Legacy `Comment.imageUrl` column still exists and is mirrored alongside `CommentImage[]` (even though `Post.imageUrl` was dropped). | Either drop `Comment.imageUrl` in a migration like `Post.imageUrl` or explain it clearly as a transition column. |
| `backend/src/posts/posts.controller.ts:121-145` & `comments.controller.ts:119-145` | Deprecated single-file routes `POST /posts/:id/image` and `POST /comments/:id/image` still exist (marked deprecated in Swagger). | Safe to keep for compatibility or remove after confirming no client calls them. |
| `jomnouy/src/views/SplashView.vue` (`/splash`) | Route exists (`router/index.ts:19-23`) with zero links pointing to it anywhere in `src/`. | Remove if unused, or note it as a preview screen. |
| `jomnouy/src/views/ModerationAnnouncementsView.vue` | Hardcoded in-memory preview (`stores/reports.ts:49-68`), **not backed by a database table**, changes disappear on page reload. | Either remove from nav/routes or clearly mark as UI preview & document in proposal. |
| `jomnouy/src/api/posts.ts` vs `jomnouy/db.json` | `jomnouy/db.json` is still tracked solely because `backend/prisma/seed.ts:18` reads it. | Keep (seed depends on it) — or move seed JSON into `backend/prisma/seed-data.json` so `jomnouy/` has zero mock remnants. |
| `backend/src/comments/comments.service.ts:307-322` | `while (grew)` BFS loop collecting nested reply IDs before `delete` to clean up image files. | Easy enough to explain, or replace with a small recursive/queue helper with a comment explaining Postgres `CASCADE` deletes rows only, not disk files. |
| `jomnouy/docs/components copy.md` *(not tracked?)* | Verify if present locally (editor tab shows it open; `git ls-files` did not list it). | Delete duplicate local draft if no longer needed. |
| `backend/src/common/filters/http-exception.filter.ts` | Only `7.4%` unit test coverage (covered indirectly by E2E). | Add a small unit test like `prisma-exception.filter.spec.ts`. |
| `backend/src/posts/image-storage.ts` | `70%` unit test coverage (lines 56, 72–82 uncovered). | Covered by real-DB E2E; add small unit tests for save/delete helpers if desired. |
| Extra libraries beyond core lectures | `file-type`, `helmet`, `@nestjs/throttler`, `argon2`, `@fontsource/reddit-sans`. | All directly justified by Weeks 8–11 labs (magic bytes, security headers, rate limit, password hashing, self-hosted OFL font). |

---

## Section F — Scope vs Proposal (`ChivInthera_proposal.md`)

### (1) Features matching MVP Stories (Must-Have)
- **Story 1** (create & browse posts across Question, Help, Rent, Sell): `HomeView`, `CreatePostView`, `PostDetailView`, `SideBar`, `POST/GET /posts`.
- **Story 3** (close/open Help — extended to Rent/Sell): `EditPostModal` Open/Closed radios, `PostDetailView` button, `Closed` badge, `PATCH /posts/:id` (`isClosed`).
- **Story 4** (edit own posts, delete own comments — extended to edit own comments & delete own posts): `EditPostModal`, `EditCommentModal`, `ConfirmDeleteModal`, `ItemActionsMenu`, `PATCH/DELETE /posts/:id`, `PATCH/DELETE /comments/:id`.
- **Story 5** (moderator review reports, delete posts/comments, ban users): `ModerationView`, `ModerationBannedUsersView`, `ModerationAllContentView`, `ReportModal`, `GET/PATCH/DELETE /reports`, `PATCH /users/:id/ban` & `unban`.
- **Story 6** (upload image on post or comment — **expanded** from 1 image to up to 5 on posts / 3 on comments): `ImagePicker`, `ImageCarousel`, `ImageViewerModal`, `POST/DELETE /posts/:id/images`, `POST/DELETE /comments/:id/images`.
- **Story 7** (pin favorite posts to top of profile — plus pinned-first on board): `ProfileView`, `PostCard`, `ItemActionsMenu`, `GET/POST/DELETE /pins`.
- **Stretch (Search, filter, pagination):** `AppHeader` search, `SideBar` categories, `PaginationControls`, `GET /posts?category=&q=&page=`, People search `GET /users?q=`.

### (2) Features NOT in the Proposal's Stories (and Recommendation)
| Feature | Code size | Recommendation |
|---|---|---|
| **In-app notifications & moderator warnings** (`NotificationBell`, `useNotificationPolling`, `notifications` store/API, `POST /reports/:id/warn`) | Medium (~700 lines across BE+FE+tests) | **Add to proposal as approved change** (explicitly allowed by teacher rule; polling only). |
| **Account Settings page & private phone number** (`SettingsView`, `/users/me`, `/users/me/password`, `/users/username-available`, `User.phone`) | Medium (~650 lines BE+FE) | **Keep as documented extra** (profile/password change are standard account management; update proposal note). |
| **Threaded comment replies** (`Comment.parentId`, `useCommentThread`, reply box) | Small (~200 lines) | **Keep as documented extra** (part of Story 1/4 community board discussion). |
| **Share link pill** (`SharePostButton.vue`) | Tiny (~60 lines) | **Keep as documented extra.** |
| **Moderation → All content page** (`ModerationAllContentView.vue`) | Small (~250 lines) | **Keep as documented extra** (helps Story 5). Add pagination or cap note. |
| **Splash screen** (`SplashView.vue`, `/splash`) | Tiny (~50 lines, unlinked) | **Remove** (dead/unlinked screen). |
| **Report reason `"Other"` written details** (`Report.details`) | Tiny (~80 lines) | **Keep as documented extra** (supports Story 5). |

### (3) Stories the Proposal Cut (Nice-to-Have) That Exist Anyway
| Cut Story | Status in code | Code size | Recommendation |
|---|---|---|---|
| **Story 9 — Admin/Mod Announcements** | **Exists as UI-only preview!** `ModerationAnnouncementsView.vue` + `reports.announcements` hardcoded array + Home right sidebar widget. No DB table, no API, resets on reload. | Small (~250 lines) | **Either remove** (cleanest for scope honesty) **or clearly label as static UI preview** and add a short note in `PROPOSAL.md` / `MILESTONES.md`. |
| **Story 2 — Blocklist** | Not built. | — | Consistent. |
| **Story 8 — Location tags** | Not built. | — | Consistent. |
| **Story 10 — Live chat / typing indicator** | Not built. | — | Consistent. |

---

## Section G — Defence Readiness

### G.1 — End-to-End Request Traces (3 Most Important Stories)

#### Trace 1: Create a Post (Story 1)
1. **Component:** `jomnouy/src/views/CreatePostView.vue` → form `@submit.prevent="submit"` validates `category`, `title` (3–100), `content`.
2. **Store:** `jomnouy/src/stores/posts.ts` → `addPost(data)` calls `postsApi.create(data)`.
3. **API file:** `jomnouy/src/api/posts.ts` → `postsApi.create(data)` calls `http('/posts', { method: 'POST', ... })`.
4. **HTTP wrapper:** `jomnouy/src/api/http.ts` → attaches `Authorization: Bearer <token>` from `authToken` (`session.ts`).
5. **Guard:** `backend/src/auth/jwt-auth.guard.ts` → `JwtAuthGuard.canActivate()` verifies HS256 JWT, queries DB `user`, rejects missing/banned (`401`/`403`), sets `request.user`.
6. **Pipe:** `backend/src/setup.ts` → global `ValidationPipe` validates `CreatePostDto` (`whitelist`, `forbidNonWhitelisted`, `transform`).
7. **Controller:** `backend/src/posts/posts.controller.ts:58` → `create(@Body() dto, @CurrentUser() user)` passes `user.id` (from JWT, never body).
8. **Service:** `backend/src/posts/posts.service.ts:112` → `PostsService.create(dto, userId)`.
9. **Prisma query:** `prisma.post.create({ data: { userId, title, content, category, isClosed }, include: POST_INCLUDE })` → returns row with `user` & `images`.
10. **Response:** `formatPost()` maps `user → author`, returns `201 Created` JSON.
11. **Store & re-render:** `posts.ts` unshifts `created` into `posts.value`, increments `total`, then `CreatePostView` optionally uploads images (`POST /posts/:id/images`) and navigates to `/posts/:id`.

#### Trace 2: Edit Own Post / Ownership Check (Story 4)
1. **Component:** `jomnouy/src/components/EditPostModal.vue` → user clicks **Save changes** → `save()`.
2. **Store:** `jomnouy/src/stores/posts.ts` → `updatePost(id, data)`.
3. **API file:** `jomnouy/src/api/posts.ts` → `postsApi.update(id, data)` → `http('/posts/:id', { method: 'PATCH', ... })`.
4. **HTTP wrapper:** `jomnouy/src/api/http.ts` → attaches `Authorization: Bearer <token>`.
5. **Guard:** `JwtAuthGuard.canActivate()` verifies token & non-banned status.
6. **Pipe:** `ValidationPipe` checks `UpdatePostDto` + `ParseIntPipe` checks `:id`.
7. **Controller:** `backend/src/posts/posts.controller.ts:65` → `update(id, dto, user)`.
8. **Service:** `backend/src/posts/posts.service.ts:135` → loads `findOne(id)` (`404` if missing), checks `if (post.userId !== user.id) throw new ForbiddenException(...)` (`403` even for moderators).
9. **Prisma query:** `prisma.post.update({ where: { id }, data: ..., include: POST_INCLUDE })`.
10. **Response:** `200 OK` formatted `Post`.
11. **Store & re-render:** `syncPost(updated)` updates `posts.value` and `currentPost.value`; Vue reactively updates card/detail page and closes modal.

#### Trace 3: Moderator Warns Author of Reported Post (Story 5 + Notifications)
1. **Component:** `jomnouy/src/views/ModerationView.vue` → click **Warn author** → submit dialog → `submitWarning()` validates 5–300 trimmed chars.
2. **Store:** `jomnouy/src/stores/reports.ts` → `warnAuthor(reportId, message)`.
3. **API file:** `jomnouy/src/api/reports.ts` → `reportsApi.warn(id, message)` → `http('/reports/:id/warn', { method: 'POST', ... })`.
4. **HTTP wrapper:** `jomnouy/src/api/http.ts` → attaches moderator Bearer JWT.
5. **Guards:** `JwtAuthGuard` (verifies JWT + not banned) then `RolesGuard` (`@Roles(['moderator'])`, `403` for members).
6. **Pipe:** `ValidationPipe` validates `WarnReportDto` (trimmed, 5–300 chars) + `ParseIntPipe`.
7. **Controller:** `backend/src/reports/reports.controller.ts:70` → `warn(id, dto, user)`.
8. **Service:** `backend/src/reports/reports.service.ts:127` → single `prisma.$transaction`: loads report (`404`), requires `status === 'pending'` (`409`), loads target post/comment author, rejects self-warn (`400`), creates `Notification` (`type: 'WARNING'`, `actorId: null`, NO reporter info), updates report `status: 'resolved'`.
9. **Response:** `201 Created` `{ report, notification }`.
10. **Store & re-render:** `applyReportUpdate()` updates report status and adjusts `pendingTotal`/`resolvedTotal`/`reportsTotal`; `ModerationView` closes modal, removes row from Pending list, shows `"Warning sent."`. On author's browser, `useNotificationPolling` fetches `/notifications/unread-count` and updates `NotificationBell`.

### G.2 — Three Realistic Live Changes a Lecturer Might Ask For
1. **Add a field** (e.g., `location` string on `Post`, max 60 chars):
   - `backend/prisma/schema.prisma` (`Post.location String? @db.VarChar(60)`) + new migration
   - `backend/src/posts/dto/create-post.dto.ts` & `update-post.dto.ts` (`@IsOptional() @IsString() @MaxLength(60)`)
   - `backend/src/posts/posts.service.ts` (pass `dto.location` in `create`/`update`)
   - `jomnouy/src/types.ts` (`Post.location?: string | null`)
   - `jomnouy/src/views/CreatePostView.vue`, `jomnouy/src/components/EditPostModal.vue`, `jomnouy/src/components/PostCard.vue`, `jomnouy/src/views/PostDetailView.vue`
2. **Add a validation rule** (e.g., `Post.title` min 5 chars instead of 3, or block banned words):
   - `backend/src/posts/dto/create-post.dto.ts` (`@MinLength(5)`) & `update-post.dto.ts`
   - `jomnouy/src/views/CreatePostView.vue` & `jomnouy/src/components/EditPostModal.vue` (`t.length < 5`)
   - Update affected test in `backend/src/posts/posts.service.spec.ts` / `jomnouy/tests/EditPostModal.test.ts`
3. **Add a status check** (e.g., disallow adding new comments to a `isClosed: true` post with `409 Conflict`):
   - `backend/src/comments/comments.service.ts` inside `create()` right after loading `post`: `if (post.isClosed) throw new ConflictException('This post is closed.')`
   - `jomnouy/src/views/PostDetailView.vue` (hide or disable comment form and show `"This post is closed."` when `store.currentPost.isClosed`)
   - Add unit test in `backend/src/comments/comments.service.spec.ts`

---

## 2. Blockers (Ordered by Risk)

1. **HIGH — Large uncommitted working tree on `main`:** ~80 modified/new files (all of multi-image posts, comment images, drop `Post.imageUrl`, UI restyle, Reddit Sans, carousel, notifications backend + frontend + moderation warn UI + Playwright tests) are **not committed or pushed to GitHub**. If the repo is graded from `origin`, none of this work exists there yet.
2. **MEDIUM — `jomnouy/docs/MILESTONES.md` has stale M4 numbers and incomplete M3 checkbox:** M4 lists `68/9/10/7` tests and "single-image upload" instead of **`90/16/49/32`** and multi-image uploads + notifications; M3 demo checkbox (`MILESTONES.md:67`) is unchecked; M5 section is absent.
3. **MEDIUM — Missing `m0` git tag & misplaced guideline docs:** `m0` does not exist locally or on `origin`. `PROPOSAL.md`, `MILESTONES.md`, and `README.md` are not at the repo root (currently inside `jomnouy/docs/` and split across `jomnouy/` + `backend/`).
4. **MEDIUM — Missing architecture diagram & screenshots in README:** Neither `jomnouy/README.md` nor `backend/README.md` has a system architecture diagram or screenshots (Guideline Appendix B). `jomnouy/README.md` also doesn't document `VITE_NOTIFICATION_POLL_MS` or `/moderation/content` / `/moderation/announcements` / `/notifications`.
5. **LOW–MEDIUM — `backend` production `npm audit` has 4 high advisories (`effect`/`prisma`):** Documented as known limitations in `AUDIT.md` (requires breaking downgrade to Prisma 6 if forced), so keep them clearly explained during defence.
6. **LOW — Unexplained/untracked local files inside repo folder:** `guideline_extracted.txt`, `Jomnouy-week5-summary.md`, `backend/coverage/` (and local-only `refs/agents/...` shadow refs holding historical `backend/.env` snapshots). Clean up local stray notes before final freeze; never push `refs/agents/`.

---

## 3. Gaps for M5 (Deployment & CI — Upcoming Week 14)

- [ ] **Dockerfiles** for `jomnouy/` (multi-stage build → Nginx static serve) and `backend/` (multi-stage NestJS build → `node dist/main` + `prisma migrate deploy`).
- [ ] **Root `docker-compose.yml`** starting PostgreSQL + `backend` + `jomnouy` (and Nginx reverse proxy) with one `docker compose up`.
- [ ] **Nginx configuration** (reverse proxy `/api` → backend, `/uploads`, SPA fallback `try_files`, `TRUST_PROXY=true` on backend when behind Nginx) + **HTTPS plan / deployment**.
- [ ] **GitHub Actions CI workflow** (`.github/workflows/ci.yml`) running lint, unit tests, E2E tests (with Postgres service container), and build on every push.
- [ ] **Root `README.md`** (with architecture diagram, screenshots, complete env var table including `VITE_NOTIFICATION_POLL_MS`, live URL, demo accounts, Swagger URL, test commands).
- [ ] **`MILESTONES.md` M5 section** with the "Explain: What happens step by step between `git push` and your change being live?" answer.
- [ ] **`m5` and `final` git tags** (at Week 14 / Week 15 freeze).

---

## 4. Decisions for You (Scope Items from Section F)

1. **`ModerationAnnouncementsView.vue` (Proposal Story 9 — cut to Nice-to-Have):** Currently a hardcoded in-memory UI preview (not saved to DB). **Choose:** remove it, OR clearly label it as a static preview / add a note in the proposal.
2. **`SplashView.vue` (`/splash`):** Unlinked dead route. **Choose:** delete it or leave it as a showcase screen.
3. **Proposal updates (`ChivInthera_proposal.md`):** Decide whether to add an "Approved Changes" note covering: (a) pagination instead of infinite scroll, (b) multi-image uploads (5/3), (c) in-app polling notifications & moderator warnings, (d) Account Settings + private phone number, (e) threaded replies.
4. **Legacy `Comment.imageUrl` column & deprecated `/image` routes:** Decide whether to drop `Comment.imageUrl` (matching how `Post.imageUrl` was dropped) before M5 or leave it as-is.
5. **Repo root file layout:** Decide whether to add thin root `README.md`, move/copy `PROPOSAL.md` and `MILESTONES.md` to root, and move `guideline_extracted.txt` / `Jomnouy-week5-summary.md` out of the repo folder.

---

## 5. Ten Most Likely Defence Questions (Short Model Answers)

1. **Why is your JWT stored in `localStorage`, and what is the security risk?**
   > It's simple and stops CSRF because browsers don't auto-send `localStorage` on cross-site requests. The risk is XSS stealing the token, so we escape all user text in Vue, never put user data in `v-html`, set `helmet()` headers, and expire tokens after 1 hour.
2. **How do you stop a member from editing someone else's post or reading someone else's notification?**
   > Both the Vue UI and the API enforce it, and the API is the real gate. `JwtAuthGuard` takes the user ID only from the verified JWT. `PostsService.update` throws `403` unless `post.userId === user.id`, and `NotificationsService.markRead` queries with `where: { id, userId }` and returns `404` for anyone else's ID.
3. **How do you prevent a user from making themselves a moderator when registering?**
   > Global `ValidationPipe` uses `whitelist: true` and `forbidNonWhitelisted: true`, so sending `"role": "moderator"` returns `400`. Even without that, `AuthService.register()` never copies `role` from the DTO — Prisma defaults it to `member`.
4. **How are passwords stored and checked?**
   > Hashed with `argon2` before saving to `User.passwordHash`, and checked with `argon2.verify`. `passwordHash` is never selected in any public Prisma query. Login returns the same generic `"Invalid email or password"` for both missing email and wrong password.
5. **How do you know an uploaded file is really an image and not a renamed script?**
   > We read the file's real magic bytes in memory with `fileTypeFromBuffer` and allow only PNG, JPEG, and WebP (refusing SVG). We ignore the client's filename and save under a random UUID. Every file in a batch is validated before any file hits disk.
6. **Why did you use a `Pin` join table instead of `Post.isPinned`?**
   > A single `isPinned` column on `Post` would pin a post globally for everyone. Because every user has their own pinned posts, `Pin(userId, postId)` is a many-to-many join table with `@@unique([userId, postId])` so one user cannot pin the same post twice.
7. **Why do replies and pins NOT use pagination?**
   > To draw a threaded comment tree in one pass, the client needs all comments of a single post at once. To put a user's pinned posts first on the board, it needs all of that user's pins. Both endpoints have a safety cap of 500 rows so responses stay bounded.
8. **How do you keep a moderator warning from exposing who reported the post?**
   > `ReportsService.warn` runs inside a single `prisma.$transaction`. It creates a `WARNING` notification with `actorId: null` and copies only the moderator's message — never `report.reporterId`.
9. **What happens if two users try to claim the same username at the exact same moment?**
   > Both pass the initial check, then PostgreSQL's unique index rejects the second write with Prisma error `P2002`. `UsersService.updateMe` catches `P2002` and turns it into `409 Conflict` (`"That username is already taken."`) instead of a `500`.
10. **If you started again, what design decision would you change?**
    > I would set up the full-stack repo layout (`PROPOSAL.md`, `MILESTONES.md`, `README.md`, and `docker-compose.yml` at the root) and drop single-image legacy columns (`Post.imageUrl` / `Comment.imageUrl`) from the start, plus consider `HttpOnly` cookies with CSRF protection for production auth.
