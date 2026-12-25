import 'dotenv/config';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Test, TestingModule } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import argon2 from 'argon2';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { configureApp } from './../src/setup.js';
import { Role } from './../src/generated/prisma/client.js';

// Real PostgreSQL E2E tests running against a dedicated database ("jomnouy_test")
// so dev data in "jomnouy" is never touched.
const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5433/jomnouy_test?schema=public';

// Minimal valid 1x1 PNG buffer for image upload tests.
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('Jomnouy API (e2e against PostgreSQL)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let uploadDir: string;
  let memberHash: string;
  let modHash: string;

  async function resetDb() {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "Pin", "Report", "Comment", "Post", "User" RESTART IDENTITY CASCADE;',
    );
    await prisma.user.createMany({
      data: [
        {
          id: 1,
          email: 'dara@example.com',
          username: 'dara',
          displayName: 'Dara',
          passwordHash: memberHash,
          role: Role.member,
        },
        {
          id: 2,
          email: 'sophea@example.com',
          username: 'sophea',
          displayName: 'Sophea',
          passwordHash: memberHash,
          role: Role.member,
        },
        {
          id: 3,
          email: 'moderator@example.com',
          username: 'moderator',
          displayName: 'Moderator',
          passwordHash: modHash,
          role: Role.moderator,
        },
      ],
    });
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('"User"', 'id'), 3, true);`,
    );
  }

  async function loginAs(email: string, password: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    return res.body.accessToken as string;
  }

  beforeAll(async () => {
    uploadDir = mkdtempSync(join(tmpdir(), 'jomnouy-e2e-uploads-'));
    process.env.DATABASE_URL = TEST_DB_URL;
    process.env.NODE_ENV = 'test';
    process.env.AUTH_RATE_LIMIT = '1000';
    process.env.UPLOAD_DIR = uploadDir;
    process.env.JWT_SECRET =
      process.env.JWT_SECRET ?? 'jomnouy_e2e_jwt_secret_key_0123456789abcdef';

    execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: TEST_DB_URL },
      stdio: 'pipe',
    });

    memberHash = await argon2.hash('member123');
    modHash = await argon2.hash('moderator123');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    const dbName = new URL(TEST_DB_URL).pathname.replace(/^\//, '');
    console.log(`[e2e] Using database: ${dbName}`);
  });

  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await app.close();
    rmSync(uploadDir, { recursive: true, force: true });
  });

  it('publishes Swagger docs at /docs', async () => {
    await request(app.getHttpServer()).get('/docs/').expect(200);
  });

  it('registers a user, prevents role escalation (400), and never leaks email or passwordHash', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'evil@example.com',
        username: 'evil_user',
        displayName: 'Evil',
        password: 'password1',
        role: 'moderator',
      })
      .expect(400);

    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'sokha@example.com',
        username: 'Sokha_1',
        displayName: 'Sokha',
        password: 'password1',
      })
      .expect(201);

    expect(res.body).toMatchObject({
      username: 'sokha_1',
      displayName: 'Sokha',
      role: 'member',
    });
    expect(res.body).not.toHaveProperty('email');
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(res.body).not.toHaveProperty('phone');
  });

  it('enforces 401 without token, 403 for wrong role/owner, and allows moderator delete', async () => {
    await request(app.getHttpServer())
      .post('/posts')
      .send({ title: 'No token', content: 'Hello', category: 'Question' })
      .expect(401);

    await request(app.getHttpServer()).get('/reports').expect(401);

    const daraToken = await loginAs('dara@example.com', 'member123');
    const sopheaToken = await loginAs('sophea@example.com', 'member123');
    const modToken = await loginAs('moderator@example.com', 'moderator123');

    const created = await request(app.getHttpServer())
      .post('/posts')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({
        title: '  Study desk  ',
        content: 'Solid wood desk.',
        category: 'Sell',
      })
      .expect(201);

    expect(created.body.title).toBe('Study desk');
    expect(created.body.userId).toBe(1);

    // Another member cannot edit or delete
    await request(app.getHttpServer())
      .patch(`/posts/${created.body.id}`)
      .set('Authorization', `Bearer ${sopheaToken}`)
      .send({ title: 'Hacked title' })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/posts/${created.body.id}`)
      .set('Authorization', `Bearer ${sopheaToken}`)
      .expect(403);

    // Member cannot read reports
    await request(app.getHttpServer())
      .get('/reports')
      .set('Authorization', `Bearer ${sopheaToken}`)
      .expect(403);

    // Moderator can read reports and delete post, but NOT edit another user's post
    await request(app.getHttpServer())
      .get('/reports')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/posts/${created.body.id}`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({ title: 'Mod edit' })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/posts/${created.body.id}`)
      .set('Authorization', `Bearer ${modToken}`)
      .expect(204);
  });

  it('paginates GET /posts and rejects invalid _sort fields (400)', async () => {
    const daraToken = await loginAs('dara@example.com', 'member123');
    for (let i = 1; i <= 3; i++) {
      await request(app.getHttpServer())
        .post('/posts')
        .set('Authorization', `Bearer ${daraToken}`)
        .send({
          title: `Post number ${i}`,
          content: `Content ${i}`,
          category: 'Question',
        })
        .expect(201);
    }

    const page = await request(app.getHttpServer())
      .get('/posts?page=2&pageSize=2')
      .expect(200);

    expect(page.body).toMatchObject({
      total: 3,
      page: 2,
      pageSize: 2,
    });
    expect(page.body.items).toHaveLength(1);

    await request(app.getHttpServer())
      .get('/posts?_sort=passwordHash')
      .expect(400);
  });

  it('uploads a real PNG image and rejects fake PNG bytes (400)', async () => {
    const daraToken = await loginAs('dara@example.com', 'member123');
    const created = await request(app.getHttpServer())
      .post('/posts')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({
        title: 'Bike for rent',
        content: 'Daily rental available.',
        category: 'Rent',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/posts/${created.body.id}/image`)
      .set('Authorization', `Bearer ${daraToken}`)
      .attach('image', Buffer.from('not a real image'), {
        filename: 'fake.png',
        contentType: 'image/png',
      })
      .expect(400);

    const uploaded = await request(app.getHttpServer())
      .post(`/posts/${created.body.id}/image`)
      .set('Authorization', `Bearer ${daraToken}`)
      .attach('image', TINY_PNG, {
        filename: 'photo.png',
        contentType: 'image/png',
      })
      .expect(201);

    expect(uploaded.body.imageUrl).toMatch(/^\/uploads\/.+\.png$/);
    await request(app.getHttpServer())
      .get(uploaded.body.imageUrl as string)
      .expect(200);
  });

  it('handles reports with "Other" details, account settings privacy, and ban/unban', async () => {
    const daraToken = await loginAs('dara@example.com', 'member123');
    const sopheaToken = await loginAs('sophea@example.com', 'member123');
    const modToken = await loginAs('moderator@example.com', 'moderator123');

    const post = await request(app.getHttpServer())
      .post('/posts')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ title: 'Test post', content: 'Body text', category: 'Sell' })
      .expect(201);

    // Other requires details (5..300)
    await request(app.getHttpServer())
      .post('/reports')
      .set('Authorization', `Bearer ${sopheaToken}`)
      .send({ reason: 'Other', details: 'no', postId: post.body.id })
      .expect(400);

    const rep = await request(app.getHttpServer())
      .post('/reports')
      .set('Authorization', `Bearer ${sopheaToken}`)
      .send({
        reason: 'Other',
        details: 'Suspicious advance payment request.',
        postId: post.body.id,
      })
      .expect(201);
    expect(rep.body.details).toBe('Suspicious advance payment request.');

    // Phone privacy: returned on /users/me, omitted on /users/1
    await request(app.getHttpServer())
      .patch('/users/me')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ phone: '+855 12-345-678' })
      .expect(200)
      .expect((r) => expect(r.body.phone).toBe('+85512345678'));

    const pub = await request(app.getHttpServer()).get('/users/1').expect(200);
    expect(pub.body).not.toHaveProperty('phone');

    // Moderator bans Dara -> Dara cannot log in (403) until unbanned
    await request(app.getHttpServer())
      .patch('/users/1/ban')
      .set('Authorization', `Bearer ${modToken}`)
      .send({ reason: 'Scam report' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'dara@example.com', password: 'member123' })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/users/1/unban')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'dara@example.com', password: 'member123' })
      .expect(200);
  });

  it('Row 11: leaves trust proxy off by default, enforces 100kb JSON cap, and blocks banned users with existing JWTs', async () => {
    // TRUST_PROXY defaults to off on the underlying Express instance
    const expressApp = app.getHttpAdapter().getInstance();
    expect(expressApp.get('trust proxy')).toBeFalsy();

    // 200 KB JSON body is rejected with 413 and consistent "Payload Too Large" label (Row 10A)
    const huge = { title: 'a'.repeat(200_000), content: 'x', category: 'Question' };
    const hugeRes = await request(app.getHttpServer())
      .post('/posts')
      .send(huge)
      .expect(413);
    expect(hugeRes.body).toEqual({
      statusCode: 413,
      error: 'Payload Too Large',
      message: 'request entity too large',
    });

    // Existing token stops working immediately after moderator bans the user
    const daraToken = await loginAs('dara@example.com', 'member123');
    const modToken = await loginAs('moderator@example.com', 'moderator123');

    await request(app.getHttpServer())
      .patch('/users/1/ban')
      .set('Authorization', `Bearer ${modToken}`)
      .send({ reason: 'Active session ban test' })
      .expect(200);

    const meRes = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${daraToken}`)
      .expect(403);
    expect(meRes.body.message).toBe('Your account has been banned.');
  });

  it('Row 6: signs JWTs with HS256 and rejects alg:none forged tokens (401)', async () => {
    const token = await loginAs('dara@example.com', 'member123');
    const [headerB64] = token.split('.');
    const header = JSON.parse(
      Buffer.from(headerB64, 'base64url').toString('utf8'),
    ) as { alg?: string };
    expect(header.alg).toBe('HS256');

    const fakeHeader = Buffer.from(
      JSON.stringify({ alg: 'none', typ: 'JWT' }),
    ).toString('base64url');
    const fakePayload = Buffer.from(
      JSON.stringify({ sub: 3, username: 'moderator', role: 'moderator' }),
    ).toString('base64url');
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${fakeHeader}.${fakePayload}.`)
      .expect(401);
  });

  it('covers remaining auth/users/comments/reports/pins routes (success, 401, 403, 400/409)', async () => {
    const daraToken = await loginAs('dara@example.com', 'member123');
    const sopheaToken = await loginAs('sophea@example.com', 'member123');
    const modToken = await loginAs('moderator@example.com', 'moderator123');

    // Duplicate registration (409)
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'dara@example.com',
        username: 'dara_copy',
        displayName: 'Dara Copy',
        password: 'password1',
      })
      .expect(409);

    // Account settings: 401 without token, 400/409 validation, 200/204 success
    await request(app.getHttpServer()).patch('/users/me').send({ displayName: 'X' }).expect(401);
    await request(app.getHttpServer()).patch('/users/me/password').send({}).expect(401);
    await request(app.getHttpServer()).get('/users/username-available?username=dara').expect(401);

    await request(app.getHttpServer())
      .get('/users/username-available?username=bad!')
      .set('Authorization', `Bearer ${daraToken}`)
      .expect(400);
    await request(app.getHttpServer())
      .get('/users/username-available?username=dara')
      .set('Authorization', `Bearer ${daraToken}`)
      .expect(200)
      .expect((r) => expect(r.body).toEqual({ available: true }));

    await request(app.getHttpServer())
      .patch('/users/me')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ username: 'sophea' })
      .expect(409);

    await request(app.getHttpServer())
      .patch('/users/me/password')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ currentPassword: 'wrongpassword', newPassword: 'newpassword1' })
      .expect(400);
    await request(app.getHttpServer())
      .patch('/users/me/password')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ currentPassword: 'member123', newPassword: 'newpassword1' })
      .expect(204);
    await loginAs('dara@example.com', 'newpassword1');

    // Moderator GET /users/banned -> 200
    await request(app.getHttpServer())
      .get('/users/banned')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(200);

    // Create post for image/comment/report/pin tests
    const post = await request(app.getHttpServer())
      .post('/posts')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ title: 'Route matrix post', content: 'Testing all routes.', category: 'Question' })
      .expect(201);

    // POST /posts/:id/image -> 401 no token, 403 wrong owner
    await request(app.getHttpServer())
      .post(`/posts/${post.body.id}/image`)
      .attach('image', TINY_PNG, { filename: 'p.png', contentType: 'image/png' })
      .expect(401);
    await request(app.getHttpServer())
      .post(`/posts/${post.body.id}/image`)
      .set('Authorization', `Bearer ${sopheaToken}`)
      .attach('image', TINY_PNG, { filename: 'p.png', contentType: 'image/png' })
      .expect(403);

    // Comments: 401/201/200/403/204
    await request(app.getHttpServer()).get('/comments').expect(200);
    await request(app.getHttpServer())
      .post('/comments')
      .send({ postId: post.body.id, content: 'Anon' })
      .expect(401);
    const comment = await request(app.getHttpServer())
      .post('/comments')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ postId: post.body.id, content: 'First comment' })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/comments/${comment.body.id}`)
      .set('Authorization', `Bearer ${sopheaToken}`)
      .send({ content: 'Hacked' })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/comments/${comment.body.id}`)
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ content: 'Edited comment' })
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/comments/${comment.body.id}`)
      .set('Authorization', `Bearer ${sopheaToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .delete(`/comments/${comment.body.id}`)
      .set('Authorization', `Bearer ${daraToken}`)
      .expect(204);

    // Reports: 401/201/403/200/204
    await request(app.getHttpServer())
      .post('/reports')
      .send({ reason: 'Spam', postId: post.body.id })
      .expect(401);
    const report = await request(app.getHttpServer())
      .post('/reports')
      .set('Authorization', `Bearer ${sopheaToken}`)
      .send({ reason: 'Spam', postId: post.body.id })
      .expect(201);
    await request(app.getHttpServer())
      .get(`/reports/${report.body.id}`)
      .set('Authorization', `Bearer ${sopheaToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/reports/${report.body.id}`)
      .set('Authorization', `Bearer ${modToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/reports/${report.body.id}`)
      .set('Authorization', `Bearer ${sopheaToken}`)
      .send({ status: 'resolved' })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/reports/${report.body.id}`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({ status: 'resolved' })
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/reports/${report.body.id}`)
      .set('Authorization', `Bearer ${sopheaToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .delete(`/reports/${report.body.id}`)
      .set('Authorization', `Bearer ${modToken}`)
      .expect(204);

    // Pins: 200/401/201/400/403/204
    await request(app.getHttpServer()).get('/pins').expect(200);
    await request(app.getHttpServer())
      .post('/pins')
      .send({ postId: post.body.id })
      .expect(401);
    const pin = await request(app.getHttpServer())
      .post('/pins')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ postId: post.body.id })
      .expect(201);
    await request(app.getHttpServer())
      .post('/pins')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ postId: post.body.id })
      .expect(400);
    await request(app.getHttpServer())
      .delete(`/pins/${pin.body.id}`)
      .expect(401);
    await request(app.getHttpServer())
      .delete(`/pins/${pin.body.id}`)
      .set('Authorization', `Bearer ${sopheaToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .delete(`/pins/${pin.body.id}`)
      .set('Authorization', `Bearer ${daraToken}`)
      .expect(204);
  });

  it('paginates /reports, /users (no q), and /users/banned and rejects bad query params (400)', async () => {
    const daraToken = await loginAs('dara@example.com', 'member123');
    const modToken = await loginAs('moderator@example.com', 'moderator123');

    // GET /users (no q) -> paginated { items, total, page, pageSize }
    const usersPage = await request(app.getHttpServer())
      .get('/users?page=1&pageSize=2')
      .expect(200);
    expect(usersPage.body).toMatchObject({ total: 3, page: 1, pageSize: 2 });
    expect(usersPage.body.items).toHaveLength(2);
    await request(app.getHttpServer()).get('/users?pageSize=500').expect(400);
    await request(app.getHttpServer()).get('/users?page=0').expect(400);
    await request(app.getHttpServer()).get('/users?_sort=passwordHash').expect(400);

    // GET /users?q= stays array (max 10) for people search
    const searchRes = await request(app.getHttpServer()).get('/users?q=da').expect(200);
    expect(Array.isArray(searchRes.body)).toBe(true);

    // GET /users/banned -> 401/403 + paginated shape + 400 bad query
    await request(app.getHttpServer()).get('/users/banned').expect(401);
    await request(app.getHttpServer())
      .get('/users/banned')
      .set('Authorization', `Bearer ${daraToken}`)
      .expect(403);
    const bannedPage = await request(app.getHttpServer())
      .get('/users/banned?page=1&pageSize=10')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(200);
    expect(bannedPage.body).toMatchObject({ items: [], total: 0, page: 1, pageSize: 10 });
    await request(app.getHttpServer())
      .get('/users/banned?pageSize=500')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(400);
    await request(app.getHttpServer())
      .get('/users/banned?_sort=email')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(400);

    // GET /reports -> 401/403 + paginated shape + 400 bad query
    await request(app.getHttpServer()).get('/reports').expect(401);
    await request(app.getHttpServer())
      .get('/reports')
      .set('Authorization', `Bearer ${daraToken}`)
      .expect(403);
    const reportsPage = await request(app.getHttpServer())
      .get('/reports?page=1&pageSize=10')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(200);
    expect(reportsPage.body).toMatchObject({ items: [], total: 0, page: 1, pageSize: 10 });
    await request(app.getHttpServer())
      .get('/reports?pageSize=500')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(400);
    await request(app.getHttpServer())
      .get('/reports?page=0')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(400);
    await request(app.getHttpServer())
      .get('/reports?_sort=passwordHash')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(400);
  });

  it('rejects upload 1 byte over 5 MB (413) and missing post (404) in uniform error JSON', async () => {
    const daraToken = await loginAs('dara@example.com', 'member123');
    const post = await request(app.getHttpServer())
      .post('/posts')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ title: 'Upload limit test', content: 'Testing 413', category: 'Sell' })
      .expect(201);

    const overLimit = Buffer.alloc(5 * 1024 * 1024 + 1, 0);
    const uploadRes = await request(app.getHttpServer())
      .post(`/posts/${post.body.id}/image`)
      .set('Authorization', `Bearer ${daraToken}`)
      .attach('image', overLimit, { filename: 'huge.png', contentType: 'image/png' })
      .expect(413);
    expect(uploadRes.body).toEqual({
      statusCode: 413,
      error: 'Payload Too Large',
      message: 'File too large',
    });

    const missingRes = await request(app.getHttpServer()).get('/posts/99999').expect(404);
    expect(missingRes.body).toEqual({
      statusCode: 404,
      error: 'Not Found',
      message: 'Post 99999 not found',
    });
  });

  it('handles parallel PATCH /users/me for the same username (one 200, one 409, never 500)', async () => {
    const daraToken = await loginAs('dara@example.com', 'member123');
    const sopheaToken = await loginAs('sophea@example.com', 'member123');

    const [resA, resB] = await Promise.all([
      request(app.getHttpServer())
        .patch('/users/me')
        .set('Authorization', `Bearer ${daraToken}`)
        .send({ username: 'race_winner' }),
      request(app.getHttpServer())
        .patch('/users/me')
        .set('Authorization', `Bearer ${sopheaToken}`)
        .send({ username: 'race_winner' }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
  });

  it('uploads a real PNG image to a comment and enforces 401/403/400', async () => {
    const daraToken = await loginAs('dara@example.com', 'member123');
    const sopheaToken = await loginAs('sophea@example.com', 'member123');

    const post = await request(app.getHttpServer())
      .post('/posts')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ title: 'Comment image post', content: 'Body text', category: 'Question' })
      .expect(201);

    const comment = await request(app.getHttpServer())
      .post('/comments')
      .set('Authorization', `Bearer ${daraToken}`)
      .send({ postId: post.body.id, content: 'Look at this photo' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/comments/${comment.body.id}/image`)
      .attach('image', TINY_PNG, { filename: 'c.png', contentType: 'image/png' })
      .expect(401);

    await request(app.getHttpServer())
      .post(`/comments/${comment.body.id}/image`)
      .set('Authorization', `Bearer ${sopheaToken}`)
      .attach('image', TINY_PNG, { filename: 'c.png', contentType: 'image/png' })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/comments/${comment.body.id}/image`)
      .set('Authorization', `Bearer ${daraToken}`)
      .attach('image', Buffer.from('fake'), { filename: 'c.png', contentType: 'image/png' })
      .expect(400);

    const uploaded = await request(app.getHttpServer())
      .post(`/comments/${comment.body.id}/image`)
      .set('Authorization', `Bearer ${daraToken}`)
      .attach('image', TINY_PNG, { filename: 'c.png', contentType: 'image/png' })
      .expect(201);

    expect(uploaded.body.imageUrl).toMatch(/^\/uploads\/.+\.png$/);
    await request(app.getHttpServer())
      .get(uploaded.body.imageUrl as string)
      .expect(200);
  });
});
