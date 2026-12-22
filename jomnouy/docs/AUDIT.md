# Security Audit — Phase 1 & Phase 2 Report (Week 9 Part C / M4)

Audit executed against the local Jomnouy API (`http://localhost:3000`) using throwaway accounts (`audit_a` id=4, `audit_b` id=5) and the seeded moderator account. The dev database was re-seeded afterwards (`npm run db:seed`: 3 users, 12 posts, 4 comments, 3 reports, 3 pins).

- **Scope:** `backend/` and `jomnouy/`
- **Date:** 2026-12-21
- **Automated test DB:** `jomnouy_test` (printed by e2e tests: `[e2e] Using database: jomnouy_test`; dev DB `jomnouy` is never touched by automated tests).
- **Phase 2 Approved Fixes Applied:** Row 11 (`TRUST_PROXY` env setting off by default, explicit `100kb` JSON/urlencoded limit, `isBanned` check in `JwtAuthGuard`), Row 10A (`413 Payload Too Large` label), Row 6 (pin `HS256` on sign & verify), Row 12 (non-breaking `npm audit fix` without `--force`). Row 8 (`Permissions-Policy`) skipped per user instruction.

---

## Audit Results (Checks 1–12)

| # | Problem | Where (file:line) | Attack (exact command) | Result observed | Status | Severity | Fix | Retest result |
|---|---|---|---|---|---|---|---|---|
| 1 | SQL injection | `backend/src/**/*.ts` (no `$queryRawUnsafe` / `$executeRawUnsafe`; Prisma typed queries) | `curl.exe -s "http://localhost:3000/posts?q=%27%20OR%20%271%27=%271"`, `curl.exe -s "http://localhost:3000/posts?q=x%27)%3B%20DROP%20TABLE%20%22Post%22%3B%20--"`, `curl.exe -s "http://localhost:3000/users?q=%27%20OR%20%271%27=%271"` | `{"items":[],"total":0,"page":1,"pageSize":10}` (`HTTP 200`), `[]` (`HTTP 200`). `GET /posts` afterwards still returned `total: 12`. Zero matches for `queryRawUnsafe` / `executeRawUnsafe`. | PASS | None | None needed. | — |
| 2 | Mass assignment of `role` | `backend/src/setup.ts`, `backend/src/auth/auth.controller.ts:25-29`, `backend/src/users/users.controller.ts:38-43` | `'{"email":"audit_mod@example.com","username":"audit_mod","displayName":"Audit Mod","password":"password1","role":"moderator"}' \| curl.exe -s -X POST http://localhost:3000/auth/register -H "Content-Type: application/json" --data-binary "@-"`; `'{"role":"moderator"}' \| curl.exe -s -X PATCH http://localhost:3000/users/me -H "Authorization: Bearer <audit_a>" -H "Content-Type: application/json" --data-binary "@-"` | Both returned `HTTP 400`: `{"statusCode":400,"error":"Bad Request","message":["property role should not exist"]}`. Registered `audit_a`/`audit_b` got `role: "member"`. | PASS | None | None needed. | — |
| 3 | Client-supplied owner fields (`userId`, `authorId`, `reporterId`) | `backend/src/setup.ts`, `backend/src/posts/posts.controller.ts:44-60`, `backend/src/comments/comments.controller.ts:39-44`, `backend/src/pins/pins.controller.ts:32-37`, `backend/src/reports/reports.controller.ts:47-51` | Sent `userId: 2` / `authorId: 2` / `reporterId: 2` on `POST /posts`, `POST /comments`, `POST /pins`, `POST /reports`, and `PATCH /posts/13`. | Every request returned `HTTP 400` (`["property userId should not exist"]`, `["property authorId should not exist"]`, `["property reporterId should not exist"]`). Valid `POST /posts` by `audit_a` stored `userId: 4` from JWT `sub`. | PASS | None | None needed. | — |
| 4 | IDOR, RBAC, no-token & garbage-token | `backend/src/auth/jwt-auth.guard.ts`, `backend/src/users/users.controller.ts:66-92`, `backend/src/reports/reports.controller.ts:32-69`, `backend/src/posts/posts.controller.ts:51-96`, `backend/src/comments/comments.controller.ts:46-66`, `backend/src/pins/pins.controller.ts:39-48` | See full route table below (`audit_b` attacking `audit_a`'s post `13`, comment `5`, pin `4`, report `4`; `moderator` editing vs deleting others' content; no token; garbage token). | Garbage token → `401 "Your session has expired, please log in again"`. No token on tested protected routes → `401 "Please log in"`. `audit_b` cross-user mutations & mod routes → all `403`. `moderator` `PATCH /posts/13` & `PATCH /comments/5` → `403`; `DELETE /comments/5` & `DELETE /posts/13` → `204`; `GET /reports` → `200`. | PASS (untested individual sub-routes noted in table) | None | None needed on tested routes. | — |
| 5 | Sensitive data exposure | `backend/src/auth/auth.service.ts:23-28`, `backend/src/users/users.controller.ts:31-36` | Inspected full JSON of `GET /auth/me`, `GET /users/me`, `GET /users`, `GET /users/1`, `GET /posts/1`, `GET /comments/1`, `GET /reports/1`, `POST /auth/login`, `POST /auth/register`. | Public endpoints return only `id, username, displayName` (+ `role` on `/users` and `/users/1`). No `email`, `passwordHash`, or `phone` leaked. `phone` returned only on `GET /users/me`. `login` returns `{ accessToken, user }` with public user fields only. | PASS | None | None needed. | — |
| 6 | Secrets, JWT algorithm & git history | `backend/src/auth/jwt-options.ts:5-18`, `backend/.env.example`, `backend/docker-compose.yml:6-11` | Read `jwt-options.ts`, `.env.example`, `docker-compose.yml`; checked `git ls-files`; scanned `git --no-pager log -p -- ':!*.docx'` for `secret\|password\|jwt`. Forged `alg: "none"` JWT sent to `GET /auth/me`. | `JWT_SECRET` read from env, refuses startup if missing or `< 32` chars, no fallback default, `expiresIn: '1h'`. `.env` not tracked. `.env.example` has placeholders only. Git history contains only placeholder & demo seed passwords. `.docx` binary diff: `UNVERIFIED`. | PASS (FIXED) | Low | Pinned `signOptions: { algorithm: 'HS256', expiresIn: '1h' }` and `verifyOptions: { algorithms: ['HS256'] }` in `backend/src/auth/jwt-options.ts`. (`POSTGRES_PASSWORD` dev default remains documented for production override.) | **PASS:** Live `POST /auth/login` issued header `{"alg":"HS256","typ":"JWT"}`. Forged `alg: "none"` `GET /auth/me` returned `{"statusCode":401,"error":"Unauthorized","message":"Your session has expired, please log in again"} [HTTP 401]`. Supertest e2e test in `app.e2e-spec.ts` passed (`jomnouy_test`). |
| 7 | XSS (`v-html` & escaping) | `jomnouy/src/components/SideBar.vue:163`, API responses | Grepped `v-html` across `jomnouy/src/**/*.vue`. Created `audit_a` displayName, post title/content, comment content, and report details containing `<img src=x onerror=alert(1)>`. | Only 1 `v-html` match: `SideBar.vue:163` (`v-html="item.icon"` using a hardcoded static SVG map). All user text uses Vue `{{ }}` mustache escaping. API stores and returns raw string verbatim in JSON (live browser rendering not clicked in this pass). | PASS (code scan; live browser render: UNVERIFIED) | None | None needed. | — |
| 8 | Security response headers (`helmet`) | `backend/src/setup.ts:17-21` | `curl.exe -sI http://localhost:3000/posts` | `X-Powered-By` is absent. Present: CSP, COOP, CORP (`cross-origin`), HSTS, `nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, etc. `Permissions-Policy` not set. | PASS (skipped polish per approval) | Info | Skipped (`Permissions-Policy` not added). | — |
| 9 | CORS | `backend/src/setup.ts` | `curl.exe -sI http://localhost:3000/posts -H "Origin: https://evil.example"` | Returned `Access-Control-Allow-Origin: http://localhost:5173` (NOT `*`, NOT `https://evil.example`), `Vary: Origin`, `Access-Control-Allow-Credentials: true`. | PASS | None | None needed. | — |
| 10A | Unexpected / malformed / large errors | `backend/src/common/filters/http-exception.filter.ts:43-62`, `backend/src/common/filters/prisma-exception.filter.ts:12-43` | Sent `{broken json`, a 200 KB JSON body, and a 500-char `title` to `POST /posts`. | Malformed JSON → `HTTP 400`. 200 KB body previously returned `HTTP 413` with `"error":"Error"`. 500-char title → `HTTP 400`. No stack traces, Prisma text, or file paths. | PASS (FIXED) | Low | Added `case 413: return 'Payload Too Large';` in `HttpExceptionFilter.statusToError`. | **PASS:** Live 200 KB `POST /posts` returned `{"statusCode":413,"error":"Payload Too Large","message":"request entity too large"} [HTTP 413]`. Supertest e2e test passed (`jomnouy_test`). |
| 10B | Login user enumeration | `backend/src/auth/auth.service.ts:68-72` | `POST /auth/login` with unknown email vs real email + wrong password. | Both returned identical `HTTP 401`: `{"statusCode":401,"error":"Unauthorized","message":"Invalid email or password"}`. | PASS | None | None needed. | — |
| 10C | Brute-force rate limit & hashing | `backend/src/auth/auth.module.ts:16-23`, `backend/src/auth/auth.controller.ts:25-37`, `backend/src/auth/auth.service.ts:55,108` | 20 consecutive wrong `POST /auth/login` requests (`AUTH_RATE_LIMIT=5/min`). | Attempts 1–5 → `HTTP 401`; attempts 6–20 → `HTTP 429`. Total: **5× 401, 15× 429**. Uses `argon2`; hash never returned. `register` 6th hit: `UNVERIFIED` live (uses same `@UseGuards(ThrottlerGuard)`). | PASS (`register` 6th hit: UNVERIFIED) | None | None needed. | — |
| 11 | Setup hardening (`TRUST_PROXY`, `100kb` JSON limit, banned active JWT) | `backend/src/config/env.validation.ts:32-55`, `backend/src/setup.ts:16-26`, `backend/src/main.ts:7`, `backend/src/auth/jwt-auth.guard.ts:15-56`, `backend/.env.example`, `backend/README.md` | Code inspection + live `POST /posts` 200 KB body + ban Dara while holding an active JWT then `GET /auth/me`. | Previously: `trust proxy` missing (rate limits would lump all users behind Nginx as `127.0.0.1`), no explicit body limit, and `JwtAuthGuard` did not re-check `isBanned`. Note: `PATCH /users/:id/ban` DOES exist today in `UsersController`. | PASS (FIXED) | Low–Medium | Added validated `TRUST_PROXY` env setting (OFF/`false` by default, enabled only when `true`/`1` behind Nginx; documented in `.env.example` and `backend/README.md`). Added explicit `app.useBodyParser('json', { limit: '100kb' })` and `urlencoded` `100kb`. Injected `PrismaService` into `JwtAuthGuard` to reject missing/banned users immediately (`403`). | **PASS:** `expressApp.get('trust proxy')` is falsy by default (`jomnouy_test`). Live 200 KB `POST /posts` → `413 Payload Too Large`. Live `PATCH /users/1/ban` (`200`) → existing JWT `GET /auth/me` immediately returned `{"statusCode":403,"error":"Forbidden","message":"Your account has been banned."} [HTTP 403]` (then unbanned `200`). Supertest e2e test passed (`jomnouy_test`). |
| 12 | Dependency advisories (`npm audit`) | `backend/package-lock.json`, `jomnouy/package-lock.json` | `npm audit --omit=dev` and `npm audit` in both `backend/` and `jomnouy/`, then `npm audit fix` (NO `--force`). | **Before:** `backend/` 4 prod (3 high, 1 critical) / 11 all (2 low, 1 mod, 7 high, 1 critical); `jomnouy/` 1 prod (1 critical `vite`) / 16 all (14 mod, 2 critical). | PARTIAL (safe fixes applied; breaking upgrades documented below) | High (dev/CLI) / Known limitations | Ran `npm audit fix` without `--force` in both folders. **Kept majors unchanged:** `prisma@7.10.1`, `@nestjs/core@12.5.1`, `vue@3.5.44`, `vite@8.4.4`. | **After:** **`jomnouy/` prod: 0 vulnerabilities** (`vite` critical fixed!). `jomnouy/` all: 5 moderate dev-only. **`backend/` prod: 0 critical** (`cross-spawn` fixed!), 3 high (`prisma`/`effect`). `backend/` all: 10 (4 low, 1 mod, 5 high, 0 critical). Remaining items listed below. |

---

## Row 12 — Known Dependency Limitations (Not Force-Upgraded)

No `--force` upgrades were run so major versions stay unchanged (`prisma` 7, `@nestjs/core` 12, `vue` 3, `vite` 8):

1. **`backend/` — `effect <=3.22.0` → `@prisma/config` → `prisma` (3 high, ReDoS in `Schema.TemplateLiteral`):**
   - *Reason skipped:* `npm audit fix --force` proposes downgrading `prisma` to `6.12.0` (breaking downgrade from Prisma 7). Wait for an upstream Prisma 7 patch. Low practical risk because `Schema.TemplateLiteral` is not fed untrusted user regex input at runtime.
2. **`backend/` — `tmp <=0.2.5` & `undici <=6.29.0` via `@nestjs/mau` (dev-only):**
   - *Reason skipped:* `npm audit fix --force` proposes downgrading `@nestjs/mau` to `0.0.6` (breaking change). `@nestjs/mau` is a CLI deployment helper and is not loaded by the running API.
3. **`backend/` — `minimatch 11.0.6–11.0.9` via `@nestjs/cli` (dev-only):**
   - *Reason skipped:* NestJS CLI build-time dependency; not part of the runtime API. Monitor `@nestjs/cli` updates.
4. **`jomnouy/` — `glob <=14.0.5` & `minimatch 7.0.0–11.0.7` via `@vue/test-utils` / `editorconfig` (5 moderate, dev-only):**
   - *Reason skipped:* `npm audit fix --force` proposes downgrading `@vue/test-utils` to `2.4.11` (breaking change). Dev/test-only packages; not shipped in the production bundle (`npm audit --omit=dev` reports **0 vulnerabilities**).

---

## Check 4 — Complete Route Matrix (31 Mapped Routes)

Statuses marked `—` mean the route is intentionally public. Cells marked `UNVERIFIED` were not directly called in the Phase 1 curl script run.

| Method | Path | Who may call it | No token | Wrong user / non-mod | Right user / mod |
|---|---|---|---|---|---|
| `POST` | `/auth/register` | Public (throttled 5/min) | `201` | — | `201` |
| `POST` | `/auth/login` | Public (throttled 5/min) | `200` | — | `200` |
| `GET` | `/auth/me` | Logged-in user (not banned) | `401` | `401` (garbage / `alg:none`) / `403` (banned) | `200` |
| `GET` | `/users/me` | Logged-in user (self only) | `401` | UNVERIFIED (uses JWT) | `200` |
| `PATCH` | `/users/me` | Logged-in user (self only) | UNVERIFIED | `400` (with `role`) | UNVERIFIED |
| `PATCH` | `/users/me/password` | Logged-in user (self only) | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| `GET` | `/users/username-available` | Logged-in user | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| `GET` | `/users/banned` | Moderator only | `401` | `403` (`audit_b`) | UNVERIFIED |
| `PATCH` | `/users/:id/ban` | Moderator only | UNVERIFIED | `403` (`audit_b`) | `200` (`mod`) |
| `PATCH` | `/users/:id/unban` | Moderator only | UNVERIFIED | UNVERIFIED | `200` (`mod`) |
| `GET` | `/users` | Public | `200` | — | `200` |
| `GET` | `/users/:id` | Public | `200` | — | `200` |
| `GET` | `/posts` | Public | `200` | — | `200` |
| `GET` | `/posts/:id` | Public | `200` | — | `200` |
| `POST` | `/posts` | Logged-in user | `401` | — | `201` (`audit_a`) |
| `PATCH` | `/posts/:id` | Owner only (mod cannot edit) | UNVERIFIED | `403` (`audit_b` & `mod`) | UNVERIFIED |
| `POST` | `/posts/:id/image` | Owner only | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| `DELETE` | `/posts/:id` | Owner or moderator | UNVERIFIED | `403` (`audit_b`) | `204` (`mod`) |
| `GET` | `/comments` | Public | UNVERIFIED | — | UNVERIFIED |
| `GET` | `/comments/:id` | Public | `200` | — | `200` |
| `POST` | `/comments` | Logged-in user | UNVERIFIED | — | `201` (`audit_a`) |
| `PATCH` | `/comments/:id` | Owner only (mod cannot edit) | UNVERIFIED | `403` (`audit_b` & `mod`) | UNVERIFIED |
| `DELETE` | `/comments/:id` | Owner or moderator | UNVERIFIED | `403` (`audit_b`) | `204` (`mod`) |
| `GET` | `/reports` | Moderator only | `401` | `403` (`audit_b`) | `200` (`mod`) |
| `GET` | `/reports/:id` | Moderator only | UNVERIFIED | UNVERIFIED | `200` (`mod`) |
| `POST` | `/reports` | Logged-in user | UNVERIFIED | — | `201` (`audit_a`) |
| `PATCH` | `/reports/:id` | Moderator only | UNVERIFIED | `403` (`audit_b`) | UNVERIFIED |
| `DELETE` | `/reports/:id` | Moderator only | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| `GET` | `/pins` | Public | UNVERIFIED | — | UNVERIFIED |
| `POST` | `/pins` | Logged-in user | UNVERIFIED | — | `201` (`audit_a`) |
| `DELETE` | `/pins/:id` | Owner only | UNVERIFIED | `403` (`audit_b`) | UNVERIFIED |

*(Every protected route's `@UseGuards(...)` decorator was verified directly in the controller source files.)*
