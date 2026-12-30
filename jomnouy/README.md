# Jomnouy Frontend (Vue 3 + TypeScript)

Vue 3 + TypeScript (strict) + Vite, Vue Router, Pinia. Connects to the real NestJS + PostgreSQL backend in `../backend`.

Typography uses **Reddit Sans** (weights 400, 500, and 600), self-hosted from `@fontsource/reddit-sans` under the **SIL Open Font License 1.1 (OFL-1.1)**.

## How to run it

1. Start PostgreSQL and the NestJS API (see `../backend/README.md`):

   ```powershell
   cd backend
   npm run db:up
   npx prisma migrate deploy
   npm run db:seed
   npm run start:dev
   ```

   Swagger API docs: **http://localhost:3000/docs**

2. In a second terminal, start the Vue frontend:

   ```powershell
   cd jomnouy
   npm install
   npm run dev     # http://localhost:5173
   ```

## Tests & Checks

```powershell
# Frontend (jomnouy/)
npm test          # Vitest + @vue/test-utils component tests
npm run check     # vue-tsc + oxlint + eslint
npm run build     # Production build

# Backend (backend/)
npm test          # Unit tests (Vitest + mocked PrismaService)
npm run test:e2e  # Supertest E2E tests against jomnouy_test DB

# Browser E2E (Playwright, in e2e/)
# Uses its own dedicated database (jomnouy_e2e) on ports 3100 (API) and 5174 (web),
# so dev servers (3000 / 5173) and dev data (jomnouy) are never touched.
cd e2e
npm install
npx playwright install chromium
cd ../backend && docker compose up -d
cd ../e2e && npm test          # Run headless E2E suite (auto-starts & stops servers)
npm run test:ui                # Open interactive Playwright UI mode
npm run report                 # Open the HTML test report
```

Playwright uses the seeded demo accounts listed below (`dara@example.com` / `member123`, `moderator@example.com` / `moderator123`).

## Demo accounts (after seeding)
| Role | Email | Password |
|---|---|---|
| Member | `dara@example.com` | `member123` |
| Member | `sophea@example.com` | `member123` |
| Moderator | `moderator@example.com` | `moderator123` |

## Routes
| Path | Page | Access |
|---|---|---|
| `/` | Home board | Public (category sidebar, debounced search, people search, URL `?category=`, `?q=` & `?page=`, always newest first with pinned-first for logged-in user) |
| `/login` | Log in | Guests only (redirects home if logged in) |
| `/signup` | Create account | Guests only (redirects home if logged in) |
| `/posts/new` | Create post | Logged-in users (`requiresAuth`, supports optional PNG/JPEG/WebP image upload) |
| `/posts/:id/edit` | Edit post | Logged-in users (`requiresAuth`; API enforces owner-only `403`) |
| `/posts/:id` | Post detail | Public read; login required to comment, reply, pin, edit, delete, or report |
| `/users/:id` | Profile page | Public read; own profile allows unpinning |
| `/profile` | Shortcut | Redirects to `/users/:myId` (or `/login?redirect=/profile` if logged out) |
| `/settings` | Account settings | Logged-in users (Profile, Password, Phone number) |
| `/moderation` | Reported content | Moderators only (`requiresAuth` + `moderatorOnly`; API enforces `RolesGuard`) |
| `/moderation/banned-users` | Banned users | Moderators only (real DB ban/unban endpoints) |
| `/:pathMatch(.*)*` | 404 page | Catch-all placed last |

## Documentation
- `docs/api-contract.md` — REST API contract (Appendix B)
- `docs/erd.md` — Database entity-relationship diagram
- `docs/components.md` — Vue component tree & menu matrix
- `docs/AUDIT.md` — Security audit table (Week 9 Part C) & `npm audit` findings
- `docs/security-checklist.md` — Live M3 security checklist
- `docs/MILESTONES.md` — Milestone checklists & design explanations (M0–M4)
