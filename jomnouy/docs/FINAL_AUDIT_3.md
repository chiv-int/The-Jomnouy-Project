# Round 2 QA Audit — Quality of Experience (`FINAL_AUDIT_3.md`)

**Role:** QA tester (second round — UX, reliability, accessibility, responsive layout, scale, abuse, fresh-start README, defence rehearsal). READ-ONLY for source code: no source files edited, no installs, no git changes.
**Audit date:** 2026-12-28
**Environment:** Isolated copy of stack — database **`jomnouy_e2e`**, API **`http://localhost:3100`**, web **`http://localhost:5174`**, upload dir **`backend/uploads-e2e`**.
**Safety guard output (run first before every pass):**
```
[e2e-db-guard] OK: database "jomnouy_e2e" ends with "_e2e".
```

---

## 1. Summary Table (Area | Result | Evidence)

| Area | Result | Evidence |
|---|---|---|
| **1. Real-app behaviour** (deep links, reload, Back/Forward, titles, favicon, console) | **PARTIAL** | Deep links & reload work (`/?category=Sell&q=desk` → `h1="Sell"`). Back/Forward works (`/?category=Rent` → `/posts/12` → back `/?category=Rent` → forward `/posts/12`). Favicon `200 OK` (`image/x-icon`, `4,286 bytes`). `0` console warnings, `0` uncaught `pageerrors`. **BUGs:** `<title>` is **`"Vite App"`** on every route; **`index.html` still loads Google Fonts CDN** despite self-hosted `@fontsource/reddit-sans`; offline error hardcodes `"port 3000"`. |
| **2. Failure states** (API down + retry, double-click submit) | **PASS** *(3G throttle & mid-upload disconnect: UNVERIFIED)* | Killing API on port `3100` rendered clean error panel `"Something went wrong — Cannot reach the server. Is the backend running on port 3000?"` with **Try again**; restarting API and clicking **Try again** recovered all `10` posts immediately. Double-clicking **Publish** on `CreatePostView` sent **`POST /posts count=1`**. Only `3` expected `ERR_CONNECTION_REFUSED` console errors while API was stopped. |
| **3. Responsive & visual** (`360`/`768`/`1100`/`1440`/`1920`, long words, tap targets) | **PASS** *(200% zoom & touch swipe: UNVERIFIED in headless)* | **`0px` horizontal overflow** at all 5 widths (`360`, `768`, `1100`, `1440`, `1920`) AND with a 95-char unbreakable title / 250-char unbreakable word at `360px` (`LONG_WORD_360px_OVERFLOW: 0px`). At `360px`, only the brand logo link (`24×24`) is `<40px`. At `768px+`, `.action-pill` buttons (`Comments`, `Share`) are `36px` tall (they expand to `40px` on phone width). |
| **4. Keyboard & accessibility** (landmarks, h1, alt, labels, lang, contrast, reduced motion) | **PARTIAL** | Exactly **`1` `<h1>`** per tested page, **`0` missing `alt`** attributes across all images, **`100%` contrast pass** (see table below), `<nav>` present everywhere. **BUGs:** **`<html lang="">` is empty** (`jomnouy/index.html:2`); **missing `<main>` landmark** on `/posts/1`, `/posts/new`, `/settings`, and `/users/1` (`hasMain: false`); **`prefers-reduced-motion` only in `ImageCarousel.vue:44`** (missing globally in `main.css`). *(Note: `SharePostButton.vue:104-112` has an unlabeled readonly `<input>`, correctly marked `aria-hidden="true" tabindex="-1"`.)* |
| **5. Data scale & asset weights** (`200` posts + `50` comments, bundle & image sizes) | **PASS** *(image resizing gap noted)* | At **213 posts** + **50 comments** on one post: `GET /posts?page=1` **`6 ms`**, `page=20` **`4 ms`**, search **`8 ms`**, `50` comments **`3 ms`**, `GET /reports` **`4 ms`**; UI rendered all `50` comments in **`624 ms`**. Main JS bundle `index-BUEzrO6R.js`: **`135,394 bytes`** (`~50 KB` gzip); CSS `60,826 bytes`. **Image gap:** board serves **full-size uploaded files** (seed photos are **`513 KB`–`1.19 MB` each**, `~6.45 MB` across 9 posts — no server thumbnails). |
| **6. Dirty input & abuse** (500-char search, special chars, `20 MB` upload, `100` rapid logins, CORS, wrong Content-Type, `>100 KB` JSON) | **PASS** | `longSearch` (`500` chars): `200`; `specialSearch` (`%_\'";<>()&`): `200`; `CORS` (`Origin: https://evil.example`): returned `http://localhost:5174` (rejected); `wrongCT` (`text/plain`): `400`; `over100k` (`120 KB` JSON): **`413 Payload Too Large`**; `up20mb` (`20 MB` PNG): **`413 Payload Too Large`**; `100` rapid `POST /auth/login` (`AUTH_RATE_LIMIT=5`): **`5 × 401`, `95 × 429`** with uniform JSON `{"statusCode":429,"error":"Too Many Requests","message":"ThrottlerException: Too Many Requests"}`. |
| **7. Fresh-start README check** (read-only literal walkthrough) | **PARTIAL** | Several stranger-blocking omissions found (listed in Section 4 below). |
| **8. Defence rehearsal checks** (2 live changes + unclear code notes) | **READY** | Exact files, commands, and tests documented in Section 5 below. |

---

## 2. Exact WCAG 2.1 Contrast Ratios (Computed from `jomnouy/src/assets/main.css`)

Every single pair passes WCAG 2.1 AA (`≥ 4.5:1` for text, `≥ 3.0:1` for UI components / focus rings):

| Pair | Foreground | Background | Ratio | AA Result |
|---|---|---|---|---|
| Body text on surface | `#1b2b22` | `#ffffff` | **14.84:1** | PASS |
| Body text on page | `#1b2b22` | `#f6faf7` | **14.09:1** | PASS |
| Muted text on surface | `#4b5d53` | `#ffffff` | **7.02:1** | PASS |
| Muted text on page | `#4b5d53` | `#f6faf7` | **6.67:1** | PASS |
| Primary button / Badge | `#ffffff` | `#1b6b44` | **6.50:1** | PASS |
| Secondary button | `#155636` | `#e3f1e9` | **7.46:1** | PASS |
| Disabled button | `#52635a` | `#e4ebe6` | **5.26:1** | PASS |
| Danger text on white | `#b3261e` | `#ffffff` | **6.54:1** | PASS |
| Danger text on unread notification | `#b3261e` | `#e3f1e9` | **5.61:1** | PASS |
| Danger button | `#ffffff` | `#b3261e` | **6.54:1** | PASS |
| Warning banner | `#78350f` | `#fef3c7` | **8.15:1** | PASS |
| Input border (UI ≥ 3:1) | `#778c7f` | `#ffffff` | **3.59:1** | PASS |
| Focus ring (UI ≥ 3:1) | `#1b6b44` | `#f6faf7` | **6.17:1** | PASS |

---

## 3. Bug List (Continuing from `FINAL_AUDIT_2.md`)

| ID | Severity | Area & Steps to Reproduce | Expected | Actual | Evidence | Likely File |
|---|---|---|---|---|---|---|
| **BUG-06** | **MEDIUM** | **Branding / UX:** Open any route (`/`, `/posts/1`, `/login`, `/users/1`). | Descriptive `<title>` per page (e.g., `"Jomnouy — Community board"`, post title on `/posts/:id`). | Every single route shows **`"Vite App"`**. | `TITLES: {"/":"Vite App","/?category=Rent&page=1":"Vite App","/posts/1":"Vite App",...}` | `jomnouy/index.html:10`, `jomnouy/src/router/index.ts` |
| **BUG-07** | **MEDIUM** | **Accessibility:** Inspect `<html>` on any page and check landmarks on `/posts/1`, `/posts/new`, `/settings`, `/users/1`. | `<html lang="en">` and one `<main>` landmark on every page. | `<html lang="">` is **empty**, and `/posts/1`, `/posts/new`, `/settings`, `/users/1` have **`hasMain: false`**. | `A11Y /posts/1: {"hasMain":false,"lang":""}` | `jomnouy/index.html:2`, `jomnouy/src/App.vue:28` (change `<div class="app-main">` or add `<main>` in those 4 views) |
| **BUG-08** | **MEDIUM** | **Privacy / Offline font rule:** Open `jomnouy/index.html`. | Self-hosted `@fontsource/reddit-sans` only — no external Google Fonts requests. | Lines `7–9` still include `<link href="https://fonts.googleapis.com/css2?family=Reddit+Sans...">`, leaking requests to Google CDN even though `@fontsource/reddit-sans` is already imported in `main.ts`. | `jomnouy/index.html:7-9` | `jomnouy/index.html:7-9` |
| **BUG-09** | **LOW–MEDIUM** | **Performance:** Load home board with photos (`/`). | Smaller thumbnails generated or compressed for board previews. | Full-resolution uploads are served directly on the board (`post-11.jpg` **`1.19 MB`**, `post-4.jpg` **`1.04 MB`**, total **`~6.45 MB`** for 9 seeded photos; user uploads up to `5 MB` each). | `node` file-size dump of `backend/prisma/seed-images/` | `backend/src/posts/image-storage.ts`, `jomnouy/src/components/ImageCarousel.vue` |
| **BUG-10** | **LOW** | **Motion accessibility:** Inspect CSS for `prefers-reduced-motion`. | Global `@media (prefers-reduced-motion: reduce)` disabling non-essential transitions/animations (`dropdownFadeIn`, skeleton pulse, sidebar slide). | Only `ImageCarousel.vue:44` checks `prefers-reduced-motion`; `main.css` does not. | `Select-String prefers-reduced-motion` returned only `ImageCarousel.vue:44` | `jomnouy/src/assets/main.css` |
| **BUG-11** | **LOW** | **Error copy:** Stop the API on a non-3000 port (e.g., `3100` or deployed domain) and open `/`. | Generic message (`"Cannot reach the server. Please check your connection and try again."`). | Hardcodes **`"Is the backend running on port 3000?"`**. | `API_DOWN_RECOVERY` output | `jomnouy/src/api/http.ts:40` |
| **BUG-12** | **LOW** | **Error polish:** Trigger `429` rate limit on `POST /auth/login`. | User-friendly message (`"Too many attempts. Please wait a minute."`). | Exposes NestJS internal label `"ThrottlerException: Too Many Requests"`. | `RATE_LIMIT_100` sample `429` JSON | `backend/src/common/filters/http-exception.filter.ts` |
| **BUG-13** | **LOW** | **Tap target polish:** Check brand link height on `360px` (`24×24`). | Minimum `40×40` interactive target on mobile. | Brand logo link measures `24×24` at `360px` (and `.action-pill` buttons are `36px` at `768px+`, though properly `40px` on phone width). | `VIEWPORT 360px: {"text":"Jomnouy","w":24,"h":24}` | `jomnouy/src/assets/main.css` |

---

## 4. Fresh-Start Check — "Things a Stranger Would Trip Over"

Reading `jomnouy/README.md` and `backend/README.md` literally as a new developer cloning the repo:

1. **No root `README.md`:** A stranger opening the GitHub repo sees `backend/`, `jomnouy/`, `e2e/` with no top-level guide explaining which folder to open first.
2. **Missing `npm install` in `backend/README.md`:** Steps jump straight to `cp .env.example .env` → `npm run db:up` without telling you to run `npm install` in `backend/` first.
3. **Database port mismatch (`5432` vs `5433`):** `backend/docker-compose.yml:11` uses `${DB_PORT:-5432}:5432`, while `backend/README.md:27` shows `localhost:5433/jomnouy`! If a stranger copies `.env.example` without noticing `DB_PORT=5433`, `prisma migrate deploy` fails to connect (or connects to a wrong local Postgres).
4. **No wait/healthcheck before `prisma migrate deploy`:** Running `npm run db:up` and immediately `npx prisma migrate deploy` can race PostgreSQL container startup.
5. **Missing `jomnouy/.env` setup note & `VITE_NOTIFICATION_POLL_MS`:** `jomnouy/README.md` never mentions `jomnouy/.env.example`, `VITE_API_URL`, or `VITE_NOTIFICATION_POLL_MS` (newly added in Stage C).
6. **Missing `prisma generate` mention:** `postinstall` runs it automatically on `npm install`, which is great — worth mentioning explicitly in case someone runs with `--ignore-scripts`.
7. **Playwright DB creation (`jomnouy_e2e`) and test DB creation (`jomnouy_test`):** Neither README explains how to create the separate `jomnouy_test` or `jomnouy_e2e` databases inside the Docker container on a fresh machine — running `npm run test:e2e` or `e2e/` `npm test` on a brand-new Docker volume will fail with *"database does not exist"*.
8. **Missing architecture diagram & screenshots** (required in Guideline Appendix B).

---

## 5. Defence Rehearsal Checks (Two Realistic Live Changes)

### Change A: "Limit a post title to 80 characters (instead of 100)"
- **Exact files to edit:**
  1. `backend/src/posts/dto/create-post.dto.ts` & `update-post.dto.ts` → `@MaxLength(80)` (also optional DB column `@db.VarChar(80)` in `schema.prisma` if asked to enforce at DB level + migration).
  2. `jomnouy/src/views/CreatePostView.vue` → `t.length > 80`, `maxlength="80"`, hint `"3 to 80 characters."`
  3. `jomnouy/src/components/EditPostModal.vue` → same `> 80` check & `maxlength="80"`.
- **Commands & tests:**
  - `backend/`: `npm run check && npm test`
  - `jomnouy/`: `npm run check && npm test`
  - Live proof: `POST /posts` with 81-char title returns `400`.
- **Difficulty:** Very easy (clean, self-contained, zero unclear code).

### Change B: "Only allow moderators to close/reopen a post (not the owner)"
- **Exact files to edit:**
  1. `backend/src/posts/posts.service.ts` inside `update()` (around line `135`): allow `isClosed`-only update when `user.role === 'moderator'`, and reject `dto.isClosed !== undefined && user.role !== 'moderator'` with `ForbiddenException`.
  2. `jomnouy/src/components/EditPostModal.vue` & `jomnouy/src/views/PostDetailView.vue`: show the `Open`/`Closed` radio or `Close request` button only when `session.isModerator` (instead of `isOwner`).
  3. Update unit tests in `backend/src/posts/posts.service.spec.ts` and `jomnouy/tests/EditPostModal.test.ts` (and `e2e/tests/posts.spec.ts`).
- **Difficulty:** Slightly trickier because **edit ownership (`post.userId !== user.id` → `403` even for moderators)** lives in the same `PostsService.update()` method — you must separate `isClosed` permission from `title`/`content`/`category` permission carefully so moderators still cannot edit another user's text!

---

## 6. Prioritised Fix List

### Must fix before the defence
1. **BUG-01** *(from `FINAL_AUDIT_2.md`)* — Fix concurrent `POST /reports/:id/warn` race (`201 + 201` → atomic `updateMany` returning `201 + 409`).
2. **Commit & push all uncommitted work** on `main` (per `FINAL_AUDIT_1.md`).
3. **Update `jomnouy/docs/MILESTONES.md`** with real test counts (`90`/`16`/`49`/`32`), multi-image uploads, notifications, and M3 demo check.
4. **BUG-06 & BUG-07 & BUG-08** — Fix `jomnouy/index.html` (`lang="en"`, remove Google Fonts CDN `<link>`, proper title + router `afterEach` page titles) and add `<main>` landmark inside `App.vue` / views.

### Should fix
5. **BUG-02** *(from `FINAL_AUDIT_2.md`)* — Decide on `ModerationAnnouncementsView` (remove or clearly label as non-persistent UI preview).
6. **BUG-03** *(from `FINAL_AUDIT_2.md`)* — Reset or reject `isClosed: true` on `category: 'Question'` in `PostsService.create` / `update`.
7. **Fresh-start README polish** — Add thin root `README.md` with architecture diagram, `DB_PORT` note, `jomnouy/.env.example` docs, `jomnouy_test`/`jomnouy_e2e` creation step, and missing route entries.
8. **BUG-11 & BUG-12** — Remove hardcoded `"port 3000"` in `http.ts:40` and map `ThrottlerException` to a friendly `429` message.

### Nice to have
9. **BUG-09** — Generate smaller WebP/JPEG thumbnails on upload for board previews (currently `513 KB`–`1.19 MB` full-size seed photos).
10. **BUG-10 & BUG-13** — Add global `@media (prefers-reduced-motion: reduce)` in `main.css` and bump mobile logo tap target to `40×40`.
11. **BUG-04** *(from `FINAL_AUDIT_2.md`)* — Prevent duplicate pending reports by the same user on the same post.

---

## 7. Items Not Tested in Round 2 & Why

- **3G network throttling & mid-upload disconnect:** Not run interactively in this headless pass (loading skeletons are covered by `e2e/tests/states.spec.ts` `1.5s` delay test).
- **Browser 200% zoom & physical touch carousel swipe:** Headless Chromium test did not simulate OS pinch/swipe gestures (carousel arrows, dots, scroll-snap, and keyboard Arrow keys are covered by `ImageCarousel.test.ts` and `images.spec.ts`).

---

## 8. Cleanup Proof

- **Temp QA folder deleted:** `Remove-Item -Recurse -Force "C:\Users\ASUS\AppData\Local\Temp\jomnouy-qa3"` → `TEMP_EXISTS=False`
- **Servers stopped:** `LISTEN_3100_5174=0`
- **`backend/uploads-e2e` emptied:** `UPLOADS_E2E_COUNT=0`
- **`jomnouy_e2e` re-seeded:** All 200 scale posts, 50 comments, and test records wiped. Dev database `jomnouy` and ports `3000`/`5173` were never touched.
- **No source files modified:** Only `jomnouy/docs/FINAL_AUDIT_3.md` was created; zero state-changing git commands were run.

Waiting for your approval before making any fixes.
