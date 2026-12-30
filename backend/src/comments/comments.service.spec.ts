import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { CommentsService } from './comments.service.js';
import * as imageStorage from '../posts/image-storage.js';
import { asPrismaService, createPrismaMock } from '../testing/prisma-mock.js';
import {
  DARA,
  MOD,
  SOPHEA,
  makeComment,
  makePost,
} from '../testing/fixtures.js';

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

describe('CommentsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: CommentsService;

  beforeEach(() => {
    vi.restoreAllMocks();
    prisma = createPrismaMock();
    service = new CommentsService(asPrismaService(prisma));
  });

  it('lists comments filtered by postId and maps user to author and images', async () => {
    prisma.comment.findMany.mockResolvedValue([makeComment()]);
    const result = await service.findAll({ postId: 3 });

    expect(result[0]?.author).toEqual({
      id: DARA.id,
      username: 'dara',
      displayName: 'Dara',
    });
    expect(result[0]?.images).toEqual([]);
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
    // Self-reply must NOT create a notification for yourself.
    expect(prisma.notification.create).not.toHaveBeenCalled();
  });

  it('notifies post author on top-level comment, skips self-comment, and notifies only parent author on reply', async () => {
    // 1. Sophea comments on Dara's post -> COMMENT_ON_POST for Dara
    prisma.post.findUnique.mockResolvedValueOnce(makePost({ id: 3, userId: DARA.id }));
    prisma.user.findUnique.mockResolvedValueOnce({ id: SOPHEA.id });
    prisma.comment.create.mockResolvedValueOnce(makeComment({ id: 10, userId: SOPHEA.id }));
    await service.create({ postId: 3, content: 'Nice!' }, SOPHEA.id);
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: {
        userId: DARA.id,
        type: 'COMMENT_ON_POST',
        actorId: SOPHEA.id,
        postId: 3,
        commentId: 10,
      },
    });

    // 2. Dara comments on Dara's own post -> NO notification
    prisma.notification.create.mockClear();
    prisma.post.findUnique.mockResolvedValueOnce(makePost({ id: 3, userId: DARA.id }));
    prisma.user.findUnique.mockResolvedValueOnce({ id: DARA.id });
    prisma.comment.create.mockResolvedValueOnce(makeComment({ id: 11, userId: DARA.id }));
    await service.create({ postId: 3, content: 'Update' }, DARA.id);
    expect(prisma.notification.create).not.toHaveBeenCalled();

    // 3. Sophea replies to Dara's comment on Dara's post -> ONLY 1 REPLY_TO_COMMENT notification
    prisma.notification.create.mockClear();
    prisma.post.findUnique.mockResolvedValueOnce(makePost({ id: 3, userId: DARA.id }));
    prisma.user.findUnique.mockResolvedValueOnce({ id: SOPHEA.id });
    prisma.comment.findUnique.mockResolvedValueOnce(makeComment({ id: 11, postId: 3, userId: DARA.id }));
    prisma.comment.create.mockResolvedValueOnce(makeComment({ id: 12, userId: SOPHEA.id, parentId: 11 }));
    await service.create({ postId: 3, parentId: 11, content: 'Thanks!' }, SOPHEA.id);
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: {
        userId: DARA.id,
        type: 'REPLY_TO_COMMENT',
        actorId: SOPHEA.id,
        postId: 3,
        commentId: 12,
      },
    });

    // 4. Moderator replies to Sophea's comment on Dara's post -> notify Sophea only, NOT Dara
    prisma.notification.create.mockClear();
    prisma.post.findUnique.mockResolvedValueOnce(makePost({ id: 3, userId: DARA.id }));
    prisma.user.findUnique.mockResolvedValueOnce({ id: MOD.id });
    prisma.comment.findUnique.mockResolvedValueOnce(makeComment({ id: 10, postId: 3, userId: SOPHEA.id }));
    prisma.comment.create.mockResolvedValueOnce(makeComment({ id: 13, userId: MOD.id, parentId: 10 }));
    await service.create({ postId: 3, parentId: 10, content: 'Noted' }, MOD.id);
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: {
        userId: SOPHEA.id,
        type: 'REPLY_TO_COMMENT',
        actorId: MOD.id,
        postId: 3,
        commentId: 13,
      },
    });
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

  it('allows owner or moderator to delete a comment and cleans up reply images only after DB delete', async () => {
    const order: string[] = [];
    const deleteFileSpy = vi
      .spyOn(imageStorage, 'deleteImageFile')
      .mockImplementation((url) => {
        order.push(`unlink:${url}`);
      });

    prisma.comment.findUnique.mockResolvedValue(makeComment({ userId: DARA.id }));
    prisma.comment.findMany.mockResolvedValue([
      makeComment({
        id: 5,
        userId: DARA.id,
        parentId: null,
        imageUrl: '/uploads/parent.png',
        images: [{ url: '/uploads/parent.png' }],
      }),
      makeComment({
        id: 6,
        userId: SOPHEA.id,
        parentId: 5,
        imageUrl: '/uploads/reply.png',
        images: [{ url: '/uploads/reply.png' }],
      }),
    ]);

    await expect(service.remove(5, SOPHEA)).rejects.toThrow(
      new ForbiddenException('You can only delete your own comments'),
    );
    expect(prisma.comment.delete).not.toHaveBeenCalled();
    expect(deleteFileSpy).not.toHaveBeenCalled();

    // If DB delete fails, NO image files may be unlinked.
    prisma.comment.delete.mockRejectedValueOnce(new Error('DB error'));
    await expect(service.remove(5, MOD)).rejects.toThrow('DB error');
    expect(deleteFileSpy).not.toHaveBeenCalled();

    prisma.comment.delete.mockImplementationOnce(async () => {
      order.push('db-delete');
    });
    await service.remove(5, MOD);
    expect(order).toEqual([
      'db-delete',
      'unlink:/uploads/parent.png',
      'unlink:/uploads/reply.png',
    ]);
  });

  it('forbids wrong owner AND moderator (403), missing file (400), and fake PNG bytes (400) on setImage', async () => {
    prisma.comment.findUnique.mockResolvedValue(makeComment({ userId: DARA.id }));
    const saveSpy = vi.spyOn(imageStorage, 'saveImageFile');
    const fakeFile = makeFile(Buffer.from('not a real image'));

    await expect(service.setImage(5, undefined, DARA)).rejects.toThrow(
      new BadRequestException('Image file is required'),
    );
    await expect(service.setImage(5, fakeFile, DARA)).rejects.toThrow(
      new BadRequestException('Only PNG, JPEG, and WebP images are allowed'),
    );
    await expect(service.setImage(5, makeFile(TINY_PNG), SOPHEA)).rejects.toThrow(
      new ForbiddenException('You can only upload images to your own comments'),
    );
    await expect(service.setImage(5, makeFile(TINY_PNG), MOD)).rejects.toThrow(
      new ForbiddenException('You can only upload images to your own comments'),
    );
    expect(saveSpy).not.toHaveBeenCalled();
    expect(prisma.commentImage.create).not.toHaveBeenCalled();
  });

  it('enforces MAX_COMMENT_IMAGES (3) inside transaction and rolls back orphan files on DB error', async () => {
    const saveSpy = vi
      .spyOn(imageStorage, 'saveImageFile')
      .mockReturnValueOnce('/uploads/c-new.png')
      .mockReturnValueOnce('/uploads/c-orphan.png');
    const deleteFileSpy = vi
      .spyOn(imageStorage, 'deleteImageFile')
      .mockImplementation(() => {});

    // 2 existing + 2 new = 4 > 3 -> 400
    prisma.comment.findUnique.mockResolvedValueOnce(
      makeComment({
        images: [
          { id: 1, url: '/uploads/a.png', position: 0 },
          { id: 2, url: '/uploads/b.png', position: 1 },
        ],
      }),
    );
    await expect(
      service.addImages(5, [makeFile(TINY_PNG), makeFile(TINY_PNG)], DARA),
    ).rejects.toThrow(
      new BadRequestException('A comment can have at most 3 images.'),
    );
    expect(saveSpy).not.toHaveBeenCalled();

    // 1 existing + 1 new = 2 <= 3 -> saved at position 1
    prisma.comment.findUnique.mockResolvedValueOnce(
      makeComment({
        imageUrl: '/uploads/a.png',
        images: [{ id: 1, url: '/uploads/a.png', position: 0 }],
      }),
    );
    prisma.comment.update.mockResolvedValueOnce(
      makeComment({
        imageUrl: '/uploads/a.png',
        images: [
          { id: 1, url: '/uploads/a.png', position: 0 },
          { id: 2, url: '/uploads/c-new.png', position: 1 },
        ],
      }),
    );
    const updated = await service.addImages(5, [makeFile(TINY_PNG)], DARA);
    expect(updated.images).toHaveLength(2);
    expect(prisma.commentImage.create).toHaveBeenCalledWith({
      data: { commentId: 5, url: '/uploads/c-new.png', position: 1 },
    });

    // DB failure cleans up newly written file
    prisma.comment.findUnique.mockResolvedValueOnce(makeComment({ images: [] }));
    prisma.commentImage.create.mockRejectedValueOnce(new Error('DB write fail'));
    await expect(service.addImages(5, [makeFile(TINY_PNG)], DARA)).rejects.toThrow(
      'DB write fail',
    );
    expect(deleteFileSpy).toHaveBeenCalledWith('/uploads/c-orphan.png');
  });

  it('removeImage forbids wrong owner and moderator, checks 404, and deletes row before file', async () => {
    const order: string[] = [];
    const deleteFileSpy = vi
      .spyOn(imageStorage, 'deleteImageFile')
      .mockImplementation(() => {
        order.push('unlink');
      });

    prisma.comment.findUnique.mockResolvedValue(
      makeComment({
        userId: DARA.id,
        images: [
          { id: 11, url: '/uploads/c1.png', position: 0 },
          { id: 12, url: '/uploads/c2.png', position: 1 },
        ],
      }),
    );

    await expect(service.removeImage(5, 11, SOPHEA)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.removeImage(5, 11, MOD)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.removeImage(5, 999, DARA)).rejects.toThrow(
      new NotFoundException('Image 999 not found on comment 5'),
    );
    expect(deleteFileSpy).not.toHaveBeenCalled();

    prisma.commentImage.delete.mockImplementationOnce(async () => {
      order.push('db-delete');
    });
    prisma.comment.update.mockResolvedValueOnce(makeComment());

    await service.removeImage(5, 11, DARA);
    expect(order).toEqual(['db-delete', 'unlink']);
    expect(prisma.comment.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { imageUrl: '/uploads/c2.png' },
    });
    expect(deleteFileSpy).toHaveBeenCalledWith('/uploads/c1.png');
  });
});
