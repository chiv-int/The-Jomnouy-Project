# Live QA Audit (`FINAL_AUDIT_2.md`)

**Role:** Strict QA tester (READ-ONLY for source code — bugs reported, none fixed).
**Audit date:** 2026-12-28
**Environment:** Isolated copy of stack — database **`jomnouy_e2e`**, API **`http://localhost:3100`**, web **`http://localhost:5174`**, upload dir **`backend/uploads-e2e`**, `AUTH_RATE_LIMIT=1000`, `VITE_NOTIFICATION_POLL_MS=1000`.
**Safety guard output (run first before every pass):**
```
[e2e-db-guard] OK: database "jomnouy_e2e" ends with "_e2e".
```
**Accounts used:** Seeded `moderator@example.com` / `moderator123`, plus throwaway accounts `qa_a`, `qa_b` (Pass 1) and `qa_a2`, `qa_b2` (Pass 2) — all wiped by re-seeding `jomnouy_e2e` at cleanup. Dev DB `jomnouy` and dev ports `3000`/`5173` were never touched.

---

## 1. Feature Inventory (`F01`–`F36`)

*(Items marked **[undocumented]** are present in the codebase/routes but missing or incomplete in `jomnouy/README.md` or `ChivInthera_proposal.md`.)*

| ID | Feature | Route / Endpoint |
|---|---|---|
| F01 | Browse home board (newest first, pinned first for current user) | `/`, `GET /posts` |
| F02 | Search posts and matching people | `/?q=`, `GET /posts?q=`, `GET /users?q=` |
| F03 | Filter posts by category (`Question`, `Help`, `Rent`, `Sell`) | `/?category=`, `GET /posts?category=` |
| F04 | Paginate board (`page`, `pageSize`) | `/?page=`, `GET /posts?page=&pageSize=` |
| F05 | Open post detail (including missing/bad ID handling) | `/posts/:id`, `GET /posts/:id` |
| F06 | Create post (with client & server validation, optional images) | `/posts/new`, `POST /posts` |
| F07 | Edit own post (modal & `/posts/:id/edit`) | `PATCH /posts/:id` |
| F08 | Delete post (owner or moderator, cascade DB + disk cleanup) | `DELETE /posts/:id` |
| F09 | Close / reopen post (`Help`, `Rent`, `Sell`) | `PATCH /posts/:id` (`isClosed`) |
| F10 | Pin / unpin post (per-user join table) | `GET/POST/DELETE /pins` |
| F11 | Share post link pill | `SharePostButton.vue` |
| F12 | Add comment on post | `POST /comments`, `GET /comments?postId=` |
| F13 | Reply to comment (indented thread, same-post check) | `POST /comments` (`parentId`) |
| F14 | Upload / remove comment images (max 3, owner only) | `POST/DELETE /comments/:id/images` |
| F15 | Edit / delete comment (cascade replies + reply image files) | `PATCH/DELETE /comments/:id` |
| F16 | Report post or comment (`Spam`, `AI-generated`, `Other` + details) | `POST /reports` |
| F17 | View profile (own & other user's read-only pins) | `/users/:id`, `/profile`, `GET /users/:id` |
| F18 | Image carousel (multi-image swipe/arrows/dots) | `ImageCarousel.vue` |
| F19 | Full-size image viewer modal (Prev/Next/Escape) | `ImageViewerModal.vue` |
| F20 | Legacy single-image upload aliases **[deprecated]** | `POST /posts/:id/image`, `POST /comments/:id/image` |
| F21 | Account dropdown menu & logout | `AccountMenu.vue` |
| F22 | Settings — display name (non-unique) | `/settings`, `PATCH /users/me` |
| F23 | Settings — username (unique, availability check) | `/settings`, `GET /users/username-available`, `PATCH /users/me` |
| F24 | Settings — change password | `/settings`, `PATCH /users/me/password` |
| F25 | Settings — private phone number (unique, masked) | `/settings`, `GET/PATCH /users/me` |
| F26 | Register new account | `/signup`, `POST /auth/register` |
| F27 | Log in (with safe relative `?redirect=` check) | `/login`, `POST /auth/login` |
| F28 | Session restore, logout, 401 expiry, banned session check | `GET /auth/me` |
| F29 | Notification bell & panel (polling, unread badge, mark read/all, warnings) **[undocumented in README]** | `GET /notifications`, `/unread-count`, `PATCH /read-all`, `/:id/read`, `DELETE /:id` |
| F30 | Moderation — pending/resolved/dismissed reports | `/moderation`, `GET/PATCH/DELETE /reports` |
| F31 | Moderation — warn author (resolves report, no reporter leak) **[undocumented in README]** | `POST /reports/:id/warn` |
| F32 | Moderation — all content browser **[undocumented in README]** | `/moderation/content` |
| F33 | Moderation — ban / unban users | `/moderation/banned-users`, `GET /users/banned`, `PATCH /users/:id/ban` & `unban` |
| F34 | Moderation — announcements (UI preview only) **[undocumented / cut story]** | `/moderation/announcements` |
| F35 | Upload / remove post images (max 5, magic bytes, 5 MB, nosniff) | `POST/DELETE /posts/:id/images` |
| F36 | 404 Not Found page & Splash screen **[`/splash` unlinked/undocumented]** | `/:pathMatch(.*)*`, `/splash` |

---

## 2. Test Matrix (4 Actors: Guest, Member A, Member B, Moderator)

| ID | Function | Guest | Member A (`qa_a`) | Other Member (`qa_b`) | Moderator | Result | Evidence |
|---|---|---|---|---|---|---|---|
| F01 | Browse home board | `200`, `Community board` | `200` | `200` | `200` | **PASS** | `h1="Community board"`, `0` pageerrors |
| F02 | Search + SQLi safety | `200` empty, DB intact | `200` | `200` | `200` | **PASS** | `' OR '1'='1` → `200 (total=0)`; `DROP TABLE` → `200` |
| F03 | Category filter (`Rent`) | `h1="Rent"` | OK | OK | OK | **PASS** | URL `/?category=Rent` |
| F04 | Pagination edges (`999`, `0`, `abc`) | `999→200 []`, `0→400`, `abc→400` | OK | OK | OK | **PASS** | Exact API status check |
| F05 | Post detail & missing/bad ID | `/posts/99999` error panel; API `abc=400`, `99999=404` | OK | OK | OK | **PASS** | `"Post 99999 not found"` |
| F06 | Create post + redirect + validation + XSS + 10k chars | Redirect `/login?redirect=/posts/new` | `spaces=400`, `>100=400`, `cat=400`; XSS+unicode+emoji+10k `201` | — | — | **PASS** | `img[src=x]=0`, `dialogs=0`, `len=10000` |
| F07 | Edit post permissions | Redirect `/login` | Owner OK (Stage D E2E) | `PATCH` `403` | `PATCH` `403` | **PASS** | `modEditPost=403`, `bEditPost=403` |
| F08 | Delete post + full cascade (DB + disk) | `401` | `204`, post `404`, comments `[]`, report `404`, `0` notifs, `0` leftover files | `DELETE` `403`; pages load cleanly after A deletes | Allowed (E2E) | **PASS** | `leftoverFiles=0`, `c=0`, `rep=404`, `notifs=0` |
| F09 | `isClosed` on `Question` post via API | — | `POST` with `category:'Question', isClosed:true` → **`201, isClosed=true`** | — | — | **FAIL** | See **BUG-03** |
| F10 | Pins duplicate race & ownership | — | Concurrent 2× `POST /pins` → `201 + 409` | `DELETE` A's pin → `403` | Own pins only | **PASS** | No `500`, clean `409` |
| F11 | Share post link pill | Works (public) | Click → `"Link copied"` | Works | Works | **PASS** | `button text: "Link copied"` |
| F12 | Comments + XSS escaping | Prompted to log in | Plain text `<img src=x>` | `POST` `201` | — | **PASS** | `0` injected `<img>`, `0` alerts |
| F13 | Replies + cross-post parent check | — | Nested reply OK | Cross-post `parentId` → `400` | — | **PASS** | `HTTP 400` |
| F14 | Comment images (max 3, mod refused) | — | Reply image `201` | 3 images `201`, 4th `400` | Upload `403` | **PASS** | `ok=201, 4th=400, mod=403, replyImg=201` |
| F15 | Parent comment delete cascade (DB + disk) | — | Reply + file gone | `DELETE` parent `204` | Allowed (E2E) | **PASS** | `fileBefore=true`, `fileAfter=false`, `commentsLeft=0` |
| F16 | Reports (`Other` + duplicate same post) | — | — | 2× `POST /reports` on same post → **`201 + 201`** | — | **INFO / LOW** | See **BUG-04** |
| F17 | Profile & bad IDs | `/users/abc` `400`, `/users/99999` `404` | Loads cleanly | Loads cleanly | Loads cleanly | **PASS** | Clean after cascade delete |
| F18–F19 | Image carousel & viewer | — | 3 imgs, Next, Escape (Stage D E2E `3/3`) | — | — | **PASS** | From `e2e/tests/images.spec.ts` |
| F22 | Settings — display name on old posts + guest redirect | Redirect `/login?redirect=/settings` | Renamed `QA Alice Renamed` shows on old post | — | — | **PASS** | `oldPost.author.displayName` updated |
| F23 | Settings — concurrent username race | — | Parallel `PATCH /users/me` `qa_race_name` → **`200 + 409`** | — | — | **PASS** | No `500` |
| F24 | Settings — change password | — | Wrong current `400`, valid `204`, new login `200` | — | — | **PASS** | `bad=400, ok=204, loginNew=200` |
| F25 | Settings — phone duplicate & privacy | Hidden on `GET /users/:id` | Set `+855 12 345 678` | `+85512345678` → `409` | Hidden publicly | **PASS** | `phoneField=undefined, emailField=undefined` |
| F26 | Register validation & duplicate email | Uppercase dup `409`, `role:'moderator'` `400` | Created `201` | Created `201` | — | **PASS** | Exact status codes |
| F27 | Login open redirect protection | `//evil.example` → `http://localhost:5174/` | Logs in safely | — | — | **PASS** | External redirect blocked |
| F28 / S01–S04 | Garbage token, multi-tab logout, banned JWT, `localStorage` tamper | Garbage token cleared, `Log in` shown | Tab 1 logout → Tab 2 reload redirects `/login`; `localStorage` tamper → API `403`, UI `?denied=1` | Existing JWT after ban → `403` immediately | — | **PASS** | All 4 session security checks passed |
| F29 | Notification bell (hidden guest, XSS plain text, single-menu rule) | `bell=0` | `imgs=0, alerts=0`, literal warning text; opening Account menu closes bell (`0` open) | `404` on A's notifs (Stage D E2E) | — | **PASS** | Verified in Pass 2 |
| F30 | Moderation reports & XSS escaping | Redirect `/login?redirect=/moderation` | — | — | `img[src=x]=0` | **PASS** | Plain text in table & detail |
| F31 | Warn author (validation + concurrent race!) | — | — | Member warn → `403` | Short `400`, spaces `400`; **concurrent 2× warn → `201 + 201`!** | **FAIL** | See **BUG-01** |
| F32 | Moderation — All content | — | — | — | Plain text XSS title, report count `1` | **PASS** | `ModAllContent row` verified |
| F33 | Ban / unban (self-ban blocked) | — | — | Ban `200`, `/auth/me` `403`, unban `200` | Self-ban `400` | **PASS** | Active session revoked instantly |
| F34 | Moderation — Announcements persistence | — | — | — | Published notice **lost on reload** | **FAIL** | See **BUG-02** |
| F35 | Post images (fake PNG, SVG, >5 MB, mixed batch, 1/5/6, `nosniff`, perms, disk delete) | `GET /uploads/...` sends `nosniff` | 1+4 `201`, 6th `400`, fake/SVG/mixed `400`, >5 MB `413`, `0` bad files written; owner delete `204` removes file | Upload `403` | Delete `403` | **PASS** | Full matrix verified |
| F36 | 404 Not Found page | `/posts/abc` & `/does-not-exist` → `"Page not found"` | — | — | — | **PASS** | Clean 404 UI |

---

## 3. BUG LIST (Ordered by Severity)

| ID | Severity | Role & Steps to Reproduce | Expected | Actual | Evidence | Likely File |
|---|---|---|---|---|---|---|
| **BUG-01** | **HIGH** | **Moderator:** Send two simultaneous `POST /reports/:id/warn` requests on the same pending report (e.g., double-click / concurrent mod tabs). | Exactly one succeeds (`201`) and the second is rejected (`409 Conflict`), creating **1** `WARNING` notification. | **Both returned `201`**, creating duplicate `WARNING` notifications because PostgreSQL's default `READ COMMITTED` transaction lets both calls read `status === 'pending'` before either writes `status: 'resolved'`. | `[FAIL] F31 (moderator) Concurrent warn on same report — 201 + 201` | `backend/src/reports/reports.service.ts:127-190` *(fix: use atomic `tx.report.updateMany({ where: { id, status: 'pending' }, data: { status: 'resolved' } })` and throw `409` if `count === 0` before creating the notification)* |
| **BUG-02** | **MEDIUM** | **Moderator:** Open `/moderation/announcements`, fill Title & Message, click **Publish**, then reload the page. | Announcement persists in PostgreSQL (or screen is clearly removed / marked non-persistent preview). | **Published announcement disappears on reload** because `reports.announcements` is a hardcoded in-memory array with no backend endpoint or DB table. | `[FAIL] F34 (moderator) Announcements persist across reload — LOST on reload (in-memory mock array only)` | `jomnouy/src/views/ModerationAnnouncementsView.vue`, `jomnouy/src/stores/reports.ts:49-68` |
| **BUG-03** | **LOW–MEDIUM** | **Member A:** Call `POST /posts` via API with `{ "title": "QA Closed Question", "content": "...", "category": "Question", "isClosed": true }`. | API refuses (`400`) or forces `isClosed: false` when `category === 'Question'`, matching the UI rule. | API returned **`HTTP 201` and stored `isClosed: true`** on a `Question` post, even though the UI hides the status control and `Closed` badge for `Question`. | `[FAIL] F09 (qa_a) API accepts isClosed:true on Question post — HTTP 201, stored isClosed=true` | `backend/src/posts/posts.service.ts:121-130` |
| **BUG-04** | **LOW** | **Member B:** Submit two `POST /reports` calls targeting the exact same post (`qa_b` reporting `post.id` twice). | Optional rule: reject duplicate pending reports by the same user (`409 Conflict`), or explicitly document allowing multiple reports. | Both returned **`201`** (no uniqueness constraint or pending-report check on `(reporterId, postId)`). | `[INFO] F16 (qa_b) Duplicate reports on same post by same user — rep1=201, rep2=201` | `backend/src/reports/reports.service.ts:60-112` |
| **BUG-05** | **LOW** | **Developer / Docs:** Check `jomnouy/README.md` route table and `.env.example` docs. | Every active route (`/moderation/content`, `/moderation/announcements`, `/splash`, notification bell) and `VITE_NOTIFICATION_POLL_MS` are documented. | Missing from `jomnouy/README.md` (bell, content/announcements, splash). Also `SplashView` is unlinked. | Cross-checked in `FINAL_AUDIT_1.md` & live QA | `jomnouy/README.md` |

---

## 4. Functions Not Tested Directly in This QA Run & Why

- **`POST /posts/:id/image` & `POST /comments/:id/image` (F20):** Deprecated legacy aliases (delegate directly to `addImages`); not called by the frontend.
- **`/splash` (F36):** Standalone unlinked animation view; no navigation path leads to it.
- **Real JPEG & WebP uploads in Pass 1:** Pass 1 tested valid PNG, fake PNG, SVG, mixed batch, and >5 MB PNG; JPEG/WebP magic-byte paths are covered in backend unit/E2E tests.
- **5-minute polling backoff & real 1-hour JWT expiration:** Wait times exceed interactive QA window; covered with fake timers in `jomnouy/tests/useNotificationPolling.test.ts` and `jwtOptions()` expiry in backend tests.
- **Pass 1 script note (not app bugs):** The 3 redirect checks (`F06`, `F22`, `F30`) showed `[FAIL]` only because the script looked for percent-encoded `%2F` while Vue Router kept readable `?redirect=/posts/new`, `/settings`, `/moderation` (confirmed working!). Pass 1's `F29` bell check read the DOM while `"Loading notifications..."` was still fetching — re-run in Pass 2 after `waitForSelector('.notification-item-btn')` passed (`imgs=0`, `alerts=0`, literal warning text confirmed).

---

## 5. Test Counts

- **Pass 1 (`run-qa.mjs`):** `45` checks (`36 PASS`, `2 INFO`, `3` URL-encoding false-negatives, `1` loading-timing re-run in Pass 2, **`3` real FAILs** → BUG-01, BUG-02, BUG-03).
- **Pass 2 (`run-qa-2.mjs`):** `9` targeted checks (**`9/9` verified** — XSS plain text in bell, Share `"Link copied"`, comment delete cascade removing disk file, open redirect blocked, permissions `403`, single-open-menu rule, `ModAllContent` plain text, password change `400/204/200`, bad user IDs `400/404`).
- **Console / Runtime Health:** `0` JS alert dialogs, `0` uncaught `pageerrors`, `2` expected browser console errors (404 on `/posts/99999` + 401 on garbage token check).

---

## 6. Cleanup Proof

Executed after Pass 2 finished:
- **Temp QA folder deleted:** `Remove-Item -Recurse -Force "C:\Users\ASUS\AppData\Local\Temp\jomnouy-qa"` → `TEMP_EXISTS=False`
- **Servers stopped:** No `Listen` sockets on ports `3100` or `5174` (only closed kernel `TimeWait` PID `0` entries remaining from the terminated run).
- **`backend/uploads-e2e` emptied:** `UPLOADS_E2E_COUNT=0`
- **Database reset:** `jomnouy_e2e` re-seeded cleanly (throwaway users `qa_a`, `qa_b`, `qa_a2`, `qa_b2` removed). Dev database `jomnouy` and ports `3000`/`5173` were never touched.
- **No source files modified:** Only `jomnouy/docs/FINAL_AUDIT_2.md` was created; no git commands changing state were run.

Waiting for your approval before fixing any reported bugs (especially **BUG-01** concurrent warn race).
