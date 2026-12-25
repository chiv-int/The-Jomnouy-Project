import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { CommentsService } from './comments.service.js';
import { asPrismaService, createPrismaMock } from '../testing/prisma-mock.js';
import {
  DARA,
  MOD,
  SOPHEA,
  makeComment,
  makePost,
} from '../testing/fixtures.js';

describe('CommentsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: CommentsService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new CommentsService(asPrismaService(prisma));
  });

  it('lists comments filtered by postId and maps user to author', async () => {
    prisma.comment.findMany.mockResolvedValue([makeComment()]);
    const result = await service.findAll({ postId: 3 });

    expect(result[0]?.author).toEqual({
      id: DARA.id,
      username: 'dara',
      displayName: 'Dara',
    });
    expect(prisma.comment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { postId: 3 },
        orderBy: { id: 'asc' },
      }),
    );
  });

  it('returns one comment or throws 404 when missing', async () => {
    prisma.comment.findUnique
      .mockResolvedValueOnce(makeComment({ id: 5 }))
      .mockResolvedValueOnce(null);

    const found = await service.findOne(5);
    expect(found.id).toBe(5);
    await expect(service.findOne(999)).rejects.toThrow(
      new NotFoundException('Comment 999 not found'),
    );
  });

  it('creates a reply when parent belongs to the same post', async () => {
    prisma.post.findUnique.mockResolvedValue(makePost({ id: 3 }));
    prisma.user.findUnique.mockResolvedValue({ id: DARA.id });
    prisma.comment.findUnique.mockResolvedValue(makeComment({ id: 2, postId: 3 }));
    prisma.comment.create.mockResolvedValue(makeComment({ id: 6, parentId: 2 }));

    const created = await service.create(
      { postId: 3, parentId: 2, content: 'Reply' },
      DARA.id,
    );
    expect(created.parentId).toBe(2);
    expect(prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { postId: 3, userId: DARA.id, parentId: 2, content: 'Reply' },
      }),
    );
  });

  it('throws 404 when creating a comment for a missing post or missing user', async () => {
    prisma.post.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.create({ postId: 999, content: 'Hi' }, DARA.id),
    ).rejects.toThrow(new NotFoundException('Post 999 not found'));

    prisma.post.findUnique.mockResolvedValueOnce(makePost({ id: 3 }));
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.create({ postId: 3, content: 'Hi' }, 999),
    ).rejects.toThrow(new NotFoundException('User 999 not found'));
    expect(prisma.comment.create).not.toHaveBeenCalled();
  });

  it('rejects a reply whose parent comment belongs to a different post (400)', async () => {
    prisma.post.findUnique.mockResolvedValue(makePost({ id: 3 }));
    prisma.user.findUnique.mockResolvedValue({ id: DARA.id });
    prisma.comment.findUnique.mockResolvedValue(makeComment({ id: 2, postId: 99 }));

    await expect(
      service.create({ postId: 3, parentId: 2, content: 'Reply' }, DARA.id),
    ).rejects.toThrow(
      new BadRequestException('Parent comment 2 belongs to a different post'),
    );
    expect(prisma.comment.create).not.toHaveBeenCalled();
  });

  it('rejects a reply to a missing parent comment (404)', async () => {
    prisma.post.findUnique.mockResolvedValue(makePost({ id: 3 }));
    prisma.user.findUnique.mockResolvedValue({ id: DARA.id });
    prisma.comment.findUnique.mockResolvedValue(null);

    await expect(
      service.create({ postId: 3, parentId: 999, content: 'Reply' }, DARA.id),
    ).rejects.toThrow(new NotFoundException('Parent comment 999 not found'));
    expect(prisma.comment.create).not.toHaveBeenCalled();
  });

  it('forbids another member or moderator from editing a comment, allows owner', async () => {
    prisma.comment.findUnique.mockResolvedValue(makeComment({ userId: DARA.id }));
    prisma.comment.update.mockResolvedValue(makeComment({ content: 'Updated' }));

    await expect(
      service.update(5, { content: 'Nope' }, SOPHEA),
    ).rejects.toThrow(
      new ForbiddenException('You can only edit your own comments'),
    );
    await expect(
      service.update(5, { content: 'Mod edit' }, MOD),
    ).rejects.toThrow(
      new ForbiddenException('You can only edit your own comments'),
    );
    expect(prisma.comment.update).not.toHaveBeenCalled();

    const updated = await service.update(5, { content: 'Updated' }, DARA);
    expect(updated.content).toBe('Updated');
    expect(prisma.comment.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 5 }, data: { content: 'Updated' } }),
    );
  });

  it('allows owner or moderator to delete a comment (including nested reply rows), forbids other members', async () => {
    prisma.comment.findUnique.mockResolvedValue(makeComment({ userId: DARA.id }));
    prisma.comment.findMany.mockResolvedValue([
      makeComment({ id: 5, userId: DARA.id, parentId: null, imageUrl: null }),
      makeComment({ id: 6, userId: SOPHEA.id, parentId: 5, imageUrl: null }),
    ]);
    prisma.comment.delete.mockResolvedValue(makeComment());

    await expect(service.remove(5, SOPHEA)).rejects.toThrow(
      new ForbiddenException('You can only delete your own comments'),
    );
    expect(prisma.comment.delete).not.toHaveBeenCalled();

    await service.remove(5, MOD);
    expect(prisma.comment.delete).toHaveBeenCalledWith({ where: { id: 5 } });
  });

  it('forbids wrong owner (403), missing file (400), and fake PNG bytes (400) on setImage', async () => {
    prisma.comment.findUnique.mockResolvedValue(makeComment({ userId: DARA.id }));
    const fakeFile = {
      originalname: 'photo.png',
      mimetype: 'image/png',
      buffer: Buffer.from('not a real image'),
    } as Express.Multer.File;

    await expect(service.setImage(5, fakeFile, SOPHEA)).rejects.toThrow(
      new ForbiddenException('You can only upload images to your own comments'),
    );
    await expect(service.setImage(5, undefined, DARA)).rejects.toThrow(
      new BadRequestException('Image file is required'),
    );
    await expect(service.setImage(5, fakeFile, DARA)).rejects.toThrow(
      new BadRequestException('Only PNG, JPEG, and WebP images are allowed'),
    );
    expect(prisma.comment.update).not.toHaveBeenCalled();
  });
});
