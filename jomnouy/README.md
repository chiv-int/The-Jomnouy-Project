# Jomnouy Frontend (Vue 3 + TypeScript)

Vue 3 + TypeScript (strict) + Vite, Vue Router, Pinia. Connects to the real NestJS + PostgreSQL backend in `../backend`.

## How to run it

1. Start PostgreSQL and the NestJS API (see `../backend/README.md`):

   ```powershell
   cd backend
   npm run db:up
   npm run db:migrate
   npm run db:seed
   npm run start:dev
   ```

2. In a second terminal, start the Vue frontend:

   ```powershell
   cd jomnouy
   npm install
   npm run dev     # http://localhost:5173
   ```

Checks: `npm run check` (type-check + oxlint + ESLint) and `npm run build`.

## Demo accounts (after seeding)
| Role | Email | Password |
|---|---|---|
| Member | `dara@example.com` | `member123` |
| Member | `sophea@example.com` | `member123` |
| Moderator | `moderator@example.com` | `moderator123` |

## Routes
| Path | Page | Access |
|---|---|---|
| `/` | Home board | Public (category sidebar, search, people search, pinned-first for logged-in user) |
| `/login` | Log in | Guests only (redirects home if logged in) |
| `/signup` | Create account | Guests only (redirects home if logged in) |
| `/posts/new` | Create post | Logged-in users (`requiresAuth`) |
| `/posts/:id/edit` | Edit post | Logged-in users (`requiresAuth`; API enforces owner-only `403`) |
| `/posts/:id` | Post detail | Public read; login required to comment, reply, pin, edit, delete, or report |
| `/users/:id` | Profile page | Public read; own profile allows unpinning |
| `/profile` | Shortcut | Redirects to `/users/:myId` (or `/login?redirect=/profile` if logged out) |
| `/moderation` | Reported content | Moderators only (`requiresAuth` + `moderatorOnly`; API enforces `RolesGuard`) |
| `/:pathMatch(.*)*` | 404 page | Catch-all placed last |

> **Route guards vs. backend guards:** Vue's `beforeEach` guard improves UX by redirecting guests to `/login` and non-moderators to `/?denied=1`. Real security is enforced on the NestJS API via `JwtAuthGuard`, `RolesGuard`, and ownership checks (`401` / `403`).

## Folders
- `src/api/` network layer: `http.ts` (uses `VITE_API_URL`, attaches `Authorization: Bearer <token>`, handles `401`) plus one file per resource (`auth`, `posts`, `comments`, `reports`, `users`, `pins`)
- `src/stores/` Pinia stores (`session`, `posts`, `reports`, `profile`)
- `src/views/` pages, `src/components/` reusable UI components, `src/composables/` small helpers
- `docs/` wireframes, component tree (`docs/components.md`), API contract (`docs/api-contract.md`), ERD (`docs/erd.md`), security checklist (`docs/security-checklist.md`), milestones (`docs/MILESTONES.md`)
