# Jomnouy Backend API (NestJS + Prisma + PostgreSQL)

Backend REST API for the Jomnouy community board web application.

---

## Prerequisites

- **Node.js**: v24 LTS (or v22+)
- **Docker Desktop**: Running for PostgreSQL 16
- **npm**: v11+

---

## Getting Started

### 1. Configure Environment Variables
Copy `.env.example` to `.env` if not already present:
```bash
cp .env.example .env
```

Ensure `DATABASE_URL` and `JWT_SECRET` (at least 32 characters) are set in `.env`:
```ini
PORT=3000
WEB_ORIGIN=http://localhost:5173
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/jomnouy?schema=public"
JWT_SECRET="replace-with-a-random-string-at-least-32-characters-long"
```

### 2. Start PostgreSQL Container
Make sure **Docker Desktop** is running, then start the PostgreSQL service:
```bash
npm run db:up
```
*(Runs `docker compose up -d` in the background).*

### 3. Run Database Migrations
Create the database tables defined in `prisma/schema.prisma`:
```bash
npm run db:migrate
```
*(Prompts for migration name if running interactively, or applies pending migrations).*

### 4. Seed Initial Data
Populate the database with the initial dataset from `jomnouy/db.json` (with `argon2`-hashed demo passwords) and reset ID sequences:
```bash
npm run db:seed
```
Seeded demo logins:
- Member: `dara@example.com` / `member123`
- Member: `sophea@example.com` / `member123`
- Moderator: `moderator@example.com` / `moderator123`

### 5. Start the Development Server
Run the NestJS application with hot-reload:
```bash
npm run start:dev
```
The server will be available at: `http://localhost:3000`.

---

## Available NPM Scripts

| Script | Command | Description |
|---|---|---|
| `npm run db:up` | `docker compose up -d` | Starts the PostgreSQL 16 container |
| `npm run db:migrate` | `prisma migrate dev` | Runs Prisma schema migrations |
| `npm run db:seed` | `prisma db seed` | Seeds tables from `db.json` and resets ID sequences |
| `npm run db:reset` | `prisma migrate reset --force` | Drops database, reapplies migrations, and seeds |
| `npm run db:studio` | `prisma studio` | Opens Prisma Studio web UI on port 5555 |
| `npm run start:dev` | `nest start --watch` | Runs backend in development watch mode |
| `npm run build` | `nest build` | Compiles the TypeScript application |
| `npm run test` | `vitest run` | Runs unit tests |
| `npm run test:e2e` | `vitest run --config ...` | Runs end-to-end API tests |
