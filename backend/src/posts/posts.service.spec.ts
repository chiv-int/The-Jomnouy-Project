import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PostsService } from './posts.service.js';
import { asPrismaService, createPrismaMock } from '../testing/prisma-mock.js';
import { DARA, MOD, SOPHEA, makePost } from '../testing/fixtures.js';

describe('PostsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: PostsService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new PostsService(asPrismaService(prisma));
  });

  it('returns paginated { items, total, page, pageSize } with search, userId, and id filters', async () => {
    // Arrange
    prisma.post.findMany.mockResolvedValue([makePost()]);
    prisma.post.count.mockResolvedValue(12);

    // Act
    const result = await service.findAll({
      category: 'Sell',
      userId: DARA.id,
      id: [10, 11],
      q: 'desk',
      page: 2,
      pageSize: 5,
    });

    // Assert
    expect(result.total).toBe(12);
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(5);
    expect(result.items[0]?.author).toEqual({
      id: DARA.id,
      username: 'dara',
      displayName: 'Dara',
    });
    expect(prisma.post.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          category: 'Sell',
          userId: DARA.id,
          id: { in: [10, 11] },
          OR: [
            { title: { contains: 'desk', mode: 'insensitive' } },
            { content: { contains: 'desk', mode: 'insensitive' } },
          ],
        },
        skip: 5,
        take: 5,
        orderBy: [{ id: 'desc' }, { id: 'asc' }],
      }),
    );
  });

  it('throws 404 when findOne misses', async () => {
    prisma.post.findUnique.mockResolvedValue(null);
    await expect(service.findOne(999)).rejects.toThrow(
      new NotFoundException('Post 999 not found'),
    );
  });

  it('creates a post using userId from token or throws 404 when user is missing', async () => {
    // Missing user
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.create(
        { title: 'Hello', content: 'Body', category: 'Question' },
        999,
      ),
    ).rejects.toThrow(new NotFoundException('User 999 not found'));
    expect(prisma.post.create).not.toHaveBeenCalled();

    // Success
    prisma.user.findUnique.mockResolvedValueOnce({ id: DARA.id });
    prisma.post.create.mockResolvedValueOnce(makePost({ title: 'Hello' }));
    const created = await service.create(
      { title: 'Hello', content: 'Body', category: 'Question' },
      DARA.id,
    );
    expect(created.title).toBe('Hello');
    expect(prisma.post.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: DARA.id, title: 'Hello' }),
      }),
    );
  });

  it('forbids another member AND a moderator from editing someone else’s post', async () => {
    prisma.post.findUnique.mockResolvedValue(makePost({ userId: DARA.id }));

    await expect(
      service.update(10, { title: 'Hacked' }, SOPHEA),
    ).rejects.toThrow(new ForbiddenException('You can only edit your own posts'));
    await expect(
      service.update(10, { title: 'Mod edit' }, MOD),
    ).rejects.toThrow(new ForbiddenException('You can only edit your own posts'));
    expect(prisma.post.update).not.toHaveBeenCalled();
  });

  it('allows owner to edit their own post', async () => {
    prisma.post.findUnique.mockResolvedValue(makePost({ userId: DARA.id }));
    prisma.post.update.mockResolvedValue(makePost({ isClosed: true }));

    const updated = await service.update(10, { isClosed: true }, DARA);
    expect(updated.isClosed).toBe(true);
    expect(prisma.post.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 10 },
        data: { isClosed: true },
      }),
    );
  });

  it('forbids another member from deleting, throws 404 when missing, and allows a moderator', async () => {
    prisma.post.findUnique.mockResolvedValueOnce(null);
    await expect(service.remove(999, DARA)).rejects.toThrow(NotFoundException);
    expect(prisma.post.delete).not.toHaveBeenCalled();

    prisma.post.findUnique.mockResolvedValue(makePost({ userId: DARA.id }));
    prisma.comment.findMany.mockResolvedValue([]);
    prisma.post.delete.mockResolvedValue(makePost());

    await expect(service.remove(10, SOPHEA)).rejects.toThrow(
      new ForbiddenException('You can only delete your own posts'),
    );
    expect(prisma.post.delete).not.toHaveBeenCalled();

    await service.remove(10, MOD);
    expect(prisma.post.delete).toHaveBeenCalledWith({ where: { id: 10 } });
  });

  it('forbids wrong owner (403), missing file (400), and fake PNG bytes (400) on setImage', async () => {
    prisma.post.findUnique.mockResolvedValue(makePost({ userId: DARA.id }));

    const fakeFile = {
      originalname: 'photo.png',
      mimetype: 'image/png',
      buffer: Buffer.from('this is not a real image'),
    } as Express.Multer.File;

    await expect(service.setImage(10, fakeFile, SOPHEA)).rejects.toThrow(
      new ForbiddenException('You can only upload images to your own posts'),
    );
    await expect(service.setImage(10, undefined, DARA)).rejects.toThrow(
      new BadRequestException('Image file is required'),
    );
    await expect(service.setImage(10, fakeFile, DARA)).rejects.toThrow(
      new BadRequestException('Only PNG, JPEG, and WebP images are allowed'),
    );
    expect(prisma.post.update).not.toHaveBeenCalled();
  });
});
