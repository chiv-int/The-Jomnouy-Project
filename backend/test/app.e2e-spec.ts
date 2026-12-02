import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { configureApp } from './../src/setup.js';

describe('REST API (e2e)', () => {
  let app: INestApplication<App>;

  const prismaMock = {
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    post: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    prismaMock.user.findMany.mockResolvedValue([{ id: 1, name: 'Dara' }]);
    prismaMock.user.findUnique.mockResolvedValue({ id: 1, name: 'Dara' });
    prismaMock.post.findUnique.mockResolvedValue(null);
    prismaMock.post.create.mockResolvedValue({
      id: 1,
      userId: 1,
      authorName: 'Dara',
      title: 'Valid title',
      content: 'Post content',
      category: 'Help',
      isClosed: false,
      createdAt: new Date('2026-11-21T00:00:00.000Z'),
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('lists users from the API', async () => {
    await request(app.getHttpServer())
      .get('/users')
      .expect(200)
      .expect([{ id: 1, name: 'Dara' }]);
  });

  it('returns the standard 404 body for a missing user', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    await request(app.getHttpServer())
      .get('/users/999')
      .expect(404)
      .expect({
        statusCode: 404,
        error: 'Not Found',
        message: 'User 999 not found',
      });
  });

  it('returns 400 for a non-numeric resource id', async () => {
    await request(app.getHttpServer())
      .get('/users/abc')
      .expect(400)
      .expect((response) => {
        expect(response.body).toMatchObject({
          statusCode: 400,
          error: 'Bad Request',
        });
      });
  });

  it('rejects invalid post data with 400', async () => {
    await request(app.getHttpServer())
      .post('/posts')
      .send({
        title: 'Hi',
        content: 'Post content',
        category: 'Help',
        userId: 1,
        authorName: 'Dara',
      })
      .expect(400)
      .expect((response) => {
        expect(response.body).toMatchObject({
          statusCode: 400,
          error: 'Bad Request',
        });
      });
  });

  it('creates a valid post with 201 and trims its title', async () => {
    await request(app.getHttpServer())
      .post('/posts')
      .send({
        title: '  Valid title  ',
        content: 'Post content',
        category: 'Help',
        userId: 1,
        authorName: 'Dara',
      })
      .expect(201);

    expect(prismaMock.post.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ title: 'Valid title' }),
      }),
    );
  });
});
