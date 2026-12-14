# Jomnouy Week 9 Security Checklist (Milestone M3)

Verified against the live NestJS + PostgreSQL backend (`http://localhost:3000`) and Vue 3 frontend (`http://localhost:5173`).

| Check | Status | Evidence / How it is enforced |
|---|---|---|
| **A01 Broken Access Control — Authentication** | PASS | `JwtAuthGuard` protects `POST/PATCH/DELETE` on `/posts`, `/comments`, `/pins`, `POST /reports`, and `GET /auth/me`. Unauthenticated `POST /posts` and `GET /reports` returned `401 Unauthorized`. |
| **A01 Broken Access Control — Roles** | PASS | `RolesGuard` + `@Roles(['moderator'])` protects `GET/PATCH/DELETE /reports`. Member (`sophea`) calling `GET /reports` returned `403 Forbidden`; moderator returned `200 OK`. |
| **A01 Broken Access Control — Ownership** | PASS | Author/reporter IDs are read from `@CurrentUser()` (the verified JWT), never the request body (`forbidNonWhitelisted` rejected spoofed `userId` with `400`). `PATCH` on posts/comments is owner-only (`403` even for moderators); `DELETE` on posts/comments allows owner or moderator (`403` for other members); `DELETE /pins/:id` is owner-only (`403`). |
| **A01 Mass Assignment / Role Escalation** | PASS | Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` rejected `"role": "moderator"` on `POST /auth/register` with `400`. `AuthService.register()` always assigns `role: member`. |
| **A02 Cryptographic Failures — Passwords & Secrets** | PASS | Passwords are hashed with `argon2` (`AuthService.register`, `prisma/seed.ts`) and verified with `argon2.verify`. `JWT_SECRET` is loaded from `.env` (gitignored) and `jwtOptions()` enforces length ≥ 32 chars and `1h` expiry. |
| **A02 Sensitive Data Exposure** | PASS | `UsersService` and `AuthService` use explicit Prisma `select` (`id`, `username`, `displayName`, `role`). Verified `GET /users`, `POST /auth/register`, and `GET /auth/me` never return `email` or `passwordHash`. |
| **A03 Injection & XSS** | PASS | All database queries use Prisma parameterized queries (no user-input SQL concatenation). Vue escapes template text by default; user content is never passed to `v-html` (only static SVG paths in `SideBar.vue`). |
| **A05 Security Misconfiguration — Headers & CORS** | PASS | `helmet()` is enabled in `backend/src/setup.ts`. Verified response headers include `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Content-Security-Policy`, `Referrer-Policy: no-referrer`, and no `X-Powered-By`. CORS is restricted to `WEB_ORIGIN` (`http://localhost:5173`). |
| **A05 Safe 500 Error Handling** | PASS (fixed) | Found and fixed in `HttpExceptionFilter`: non-`HttpException` errors previously returned `exception.message`. Now they always return generic `"Internal server error"` so database/internal details and stack traces are never leaked. |
| **A07 Identification & Auth Failures** | PASS | `POST /auth/login` returns the same generic `"Invalid email or password"` (`401`) for unknown email and wrong password (prevents account enumeration). `ThrottlerGuard` limits `/auth/login` and `/auth/register` to 5 requests/minute — verified 6th attempt returned `429 Too Many Requests`. |
| **Client-side Route Guards & Open Redirect** | PASS | Vue Router checks `requiresAuth` and `moderatorOnly` after `session.restore()` finishes in `main.ts`. `LoginView` and `SignUpView` validate `?redirect=` to allow only relative paths starting with `/` (blocking `//evil.com`). |

## Known Trade-off & Future Hardening (M4+)
- **JWT in `localStorage`:** Simple and immune to CSRF, but readable by JavaScript if XSS ever occurred. Mitigated by Vue's escaping, zero user-data `v-html`, short `1h` token expiry, and `helmet()` headers. Switching to `HttpOnly` cookies + CSRF tokens is a documented production upgrade.
- **No HTTPS locally:** Local development uses `http://localhost`; deployment (M4) must serve over HTTPS.
