import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PostsService } from './posts.service.js';
import * as imageStorage from './image-storage.js';
import { asPrismaService, createPrismaMock } from '../testing/prisma-mock.js';
import { DARA, MOD, SOPHEA, makePost } from '../testing/fixtures.js';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function makeFile(buffer: Buffer, name = 'photo.png'): Express.Multer.File {
  return {
    originalname: name,
    mimetype: 'image/png',
    buffer,
  } as Express.Multer.File;
}

describe('PostsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: PostsService;

  beforeEach(() => {
    vi.restoreAllMocks();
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
    expect(result.items[0]?.images).toEqual([]);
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
    const saveSpy = vi.spyOn(imageStorage, 'saveImageFile');

    const fakeFile = makeFile(Buffer.from('this is not a real image'));

    await expect(service.setImage(10, undefined, DARA)).rejects.toThrow(
      new BadRequestException('Image file is required'),
    );
    await expect(service.setImage(10, fakeFile, DARA)).rejects.toThrow(
      new BadRequestException('Only PNG, JPEG, and WebP images are allowed'),
    );
    await expect(service.setImage(10, makeFile(TINY_PNG), SOPHEA)).rejects.toThrow(
      new ForbiddenException('You can only upload images to your own posts'),
    );
    expect(saveSpy).not.toHaveBeenCalled();
    expect(prisma.postImage.create).not.toHaveBeenCalled();
  });

  it('rejects whole batch when one file is invalid without saving anything', async () => {
    prisma.post.findUnique.mockResolvedValue(makePost({ userId: DARA.id }));
    const saveSpy = vi.spyOn(imageStorage, 'saveImageFile');

    await expect(
      service.addImages(
        10,
        [makeFile(TINY_PNG, 'good.png'), makeFile(Buffer.from('not png'), 'bad.png')],
        DARA,
      ),
    ).rejects.toThrow(
      new BadRequestException('Only PNG, JPEG, and WebP images are allowed'),
    );

    expect(saveSpy).not.toHaveBeenCalled();
    expect(prisma.postImage.create).not.toHaveBeenCalled();
  });

  it('enforces MAX_POST_IMAGES inside the transaction and saves valid batch in order', async () => {
    const saveSpy = vi
      .spyOn(imageStorage, 'saveImageFile')
      .mockReturnValueOnce('/uploads/new-1.png')
      .mockReturnValueOnce('/uploads/new-2.png');

    // 4 existing + 2 new = 6 > 5 -> reject
    prisma.post.findUnique.mockResolvedValueOnce(
      makePost({
        images: [
          { id: 1, url: '/uploads/a.png', position: 0 },
          { id: 2, url: '/uploads/b.png', position: 1 },
          { id: 3, url: '/uploads/c.png', position: 2 },
          { id: 4, url: '/uploads/d.png', position: 3 },
        ],
      }),
    );

    await expect(
      service.addImages(10, [makeFile(TINY_PNG), makeFile(TINY_PNG)], DARA),
    ).rejects.toThrow(
      new BadRequestException('A post can have at most 5 images.'),
    );
    expect(saveSpy).not.toHaveBeenCalled();
    expect(prisma.postImage.create).not.toHaveBeenCalled();

    // 1 existing + 2 new = 3 <= 5 -> save at positions 1 and 2
    prisma.post.findUnique.mockResolvedValueOnce(
      makePost({
        images: [{ id: 1, url: '/uploads/a.png', position: 0 }],
      }),
    );
    prisma.post.findUniqueOrThrow.mockResolvedValueOnce(
      makePost({
        images: [
          { id: 1, url: '/uploads/a.png', position: 0 },
          { id: 2, url: '/uploads/new-1.png', position: 1 },
          { id: 3, url: '/uploads/new-2.png', position: 2 },
        ],
      }),
    );

    const updated = await service.addImages(
      10,
      [makeFile(TINY_PNG, '1.png'), makeFile(TINY_PNG, '2.png')],
      DARA,
    );

    expect(updated.images).toEqual([
      { id: 1, url: '/uploads/a.png' },
      { id: 2, url: '/uploads/new-1.png' },
      { id: 3, url: '/uploads/new-2.png' },
    ]);
    expect(prisma.postImage.create).toHaveBeenNthCalledWith(1, {
      data: { postId: 10, url: '/uploads/new-1.png', position: 1 },
    });
    expect(prisma.postImage.create).toHaveBeenNthCalledWith(2, {
      data: { postId: 10, url: '/uploads/new-2.png', position: 2 },
    });
  });

  it('cleans up newly saved files if DB write fails during addImages', async () => {
    vi.spyOn(imageStorage, 'saveImageFile').mockReturnValue('/uploads/orphan.png');
    const deleteFileSpy = vi
      .spyOn(imageStorage, 'deleteImageFile')
      .mockImplementation(() => {});

    prisma.post.findUnique.mockResolvedValueOnce(makePost({ images: [] }));
    prisma.postImage.create.mockRejectedValueOnce(new Error('DB write failed'));

    await expect(
      service.addImages(10, [makeFile(TINY_PNG)], DARA),
    ).rejects.toThrow('DB write failed');

    expect(deleteFileSpy).toHaveBeenCalledWith('/uploads/orphan.png');
  });

  it('removeImage checks owner/404 and deletes DB row before removing file', async () => {
    const order: string[] = [];
    const deleteFileSpy = vi
      .spyOn(imageStorage, 'deleteImageFile')
      .mockImplementation(() => {
        order.push('unlink');
      });

    prisma.post.findUnique.mockResolvedValue(
      makePost({
        userId: DARA.id,
        images: [
          { id: 101, url: '/uploads/one.png', position: 0 },
          { id: 102, url: '/uploads/two.png', position: 1 },
        ],
      }),
    );

    await expect(service.removeImage(10, 101, SOPHEA)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.removeImage(10, 999, DARA)).rejects.toThrow(
      new NotFoundException('Image 999 not found on post 10'),
    );
    expect(deleteFileSpy).not.toHaveBeenCalled();

    // If DB delete fails, file must NOT be unlinked.
    prisma.postImage.delete.mockRejectedValueOnce(new Error('DB failure'));
    await expect(service.removeImage(10, 101, DARA)).rejects.toThrow(
      'DB failure',
    );
    expect(deleteFileSpy).not.toHaveBeenCalled();

    // Success: DB delete happens BEFORE unlink.
    prisma.postImage.delete.mockImplementationOnce(async () => {
      order.push('db-delete');
    });

    await service.removeImage(10, 101, DARA);
    expect(order).toEqual(['db-delete', 'unlink']);
    expect(deleteFileSpy).toHaveBeenCalledWith('/uploads/one.png');
  });

  it('remove deletes all post and comment files only AFTER DB delete succeeds', async () => {
    const order: string[] = [];
    const deleteFileSpy = vi
      .spyOn(imageStorage, 'deleteImageFile')
      .mockImplementation((url) => {
        order.push(`unlink:${url}`);
      });

    prisma.post.findUnique.mockResolvedValue(
      makePost({
        images: [
          { id: 1, url: '/uploads/p1.png', position: 0 },
          { id: 2, url: '/uploads/p2.png', position: 1 },
        ],
      }),
    );
    prisma.comment.findMany.mockResolvedValue([
      { imageUrl: '/uploads/c1.png', images: [{ url: '/uploads/c2.png' }] },
    ]);

    // DB delete throws -> zero files deleted.
    prisma.post.delete.mockRejectedValueOnce(new Error('Cannot delete'));
    await expect(service.remove(10, DARA)).rejects.toThrow('Cannot delete');
    expect(deleteFileSpy).not.toHaveBeenCalled();

    // Success -> DB delete first, then unique files unlinked.
    prisma.post.delete.mockImplementationOnce(async () => {
      order.push('db-delete');
    });
    await service.remove(10, DARA);
    expect(order).toEqual([
      'db-delete',
      'unlink:/uploads/p1.png',
      'unlink:/uploads/p2.png',
      'unlink:/uploads/c1.png',
      'unlink:/uploads/c2.png',
    ]);
  });
});
