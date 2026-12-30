# Jomnouy Backend API (NestJS + Prisma + PostgreSQL)

Backend REST API for the Jomnouy community board web application.

## Getting Started

1. Copy `.env.example` to `.env` and fill in `DATABASE_URL` and `JWT_SECRET` (at least 32 characters).
   The API validates `.env` at startup via `@nestjs/config` and refuses to boot if required values are missing or invalid.
2. Start PostgreSQL, migrate, seed, and run:

```powershell
cd backend
npm run db:up
npx prisma migrate deploy
npm run db:seed
npm run start:dev
```

- **API:** `http://localhost:3000`
- **Swagger docs:** `http://localhost:3000/docs` (click **Authorize** and paste a Bearer JWT to test protected routes)

## Environment Variables

| Variable | Purpose | Default / Example |
|---|---|---|
| `PORT` | HTTP port | `3000` |
| `WEB_ORIGIN` | Allowed CORS origin | `http://localhost:5173` |
| `DATABASE_URL` | PostgreSQL connection URL | `postgresql://postgres:postgres@localhost:5433/jomnouy?schema=public` |
| `JWT_SECRET` | Secret for signing JWTs (min 32 chars) | placeholder in `.env.example` |
| `AUTH_RATE_LIMIT` | Max login/register requests per minute | `5` (raised in E2E tests) |
| `TRUST_PROXY` | Trust 1 proxy hop for `X-Forwarded-For` (`false` by default). Turn it on (`true`) **only behind Nginx** so the rate limit sees the real client address instead of `127.0.0.1`. | `false` |
| `UPLOAD_DIR` | Folder for uploaded post images | `uploads` |
| `MAX_IMAGE_MB` | Maximum uploaded post image size in MB (integer `1`–`20`) | `5` |
| `MAX_POST_IMAGES` | Maximum number of images per post (integer `1`–`10`) | `5` |
| `MAX_COMMENT_IMAGES` | Maximum number of images per comment (integer `1`–`10`) | `3` |
| `SWAGGER_ENABLED` | Mount Swagger UI at `/docs` (`true` by default; never auto-disabled by `NODE_ENV`). Decide at deployment; the course requires the API documentation to be available. | `true` |

## Seeded Demo Accounts

| Role | Email | Password |
|---|---|---|
| Member | `dara@example.com` | `member123` |
| Member | `sophea@example.com` | `member123` |
| Moderator | `moderator@example.com` | `moderator123` |

## Try the Upload

**In Swagger UI (`http://localhost:3000/docs`):**
1. Call `POST /auth/login` with `dara@example.com` / `member123` and copy `accessToken`.
2. Click **Authorize** at the top right, paste the token, and confirm.
3. Create a post via `POST /posts` (or pick one owned by Dara) and note its `id`.
4. Expand `POST /posts/{id}/images`, enter `id`, attach up to `MAX_POST_IMAGES` PNG, JPEG, or WebP files (`≤ MAX_IMAGE_MB` each) under the `images` field, and click **Execute**.
   *(The older single-file `POST /posts/{id}/image` route is still available but marked deprecated in Swagger.)*
5. To remove one image, call `DELETE /posts/{id}/images/{imageId}` as the post owner (`204 No Content`).

**With `curl.exe` (Windows PowerShell):**
```powershell
$token = ('{"email":"dara@example.com","password":"member123"}' | curl.exe -s -X POST http://localhost:3000/auth/login -H "Content-Type: application/json" --data-binary "@-" | ConvertFrom-Json).accessToken
curl.exe -i -X POST http://localhost:3000/posts/1/images -H "Authorization: Bearer $token" -F "images=@C:\path\to\one.png;type=image/png" -F "images=@C:\path\to\two.png;type=image/png"
curl.exe -i -X DELETE http://localhost:3000/posts/1/images/1 -H "Authorization: Bearer $token"
```

## Known Limitations

- `GET /comments` and `GET /pins` are **not paginated** — both apply a safety cap of `500` rows ordered by `id asc`. Reply threads need all comments of a post at once to walk parent links depth-first, and pinned-first ordering on the home board needs all of a user's pins at once.
- In-app notifications (`GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read`, `DELETE /notifications/:id`, plus moderator `POST /reports/:id/warn`) use simple polling only (no WebSockets, email, or push notifications).

## Tests & Checks

```powershell
npm test          # Unit tests (Vitest + mocked PrismaService)
npm run test:cov  # Unit tests with V8 coverage report
npm run test:e2e  # Real-DB Supertest E2E tests (uses dedicated jomnouy_test DB)
npm run check     # oxlint + nest build
npm run db:studio # Prisma Studio at http://localhost:5555
```
