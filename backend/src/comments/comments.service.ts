import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCommentDto } from './dto/create-comment.dto.js';
import { UpdateCommentDto } from './dto/update-comment.dto.js';
import { ListCommentsQuery } from './dto/list-comments.query.js';
import { NotificationType, Prisma } from '../generated/prisma/client.js';
import type { AuthUser } from '../auth/auth-user.js';
import {
  MAX_COMMENT_IMAGES,
  deleteImageFile,
  saveImageFile,
  validateImageBatch,
} from '../posts/image-storage.js';

const COMMENT_INCLUDE = {
  user: {
    select: {
      id: true,
      username: true,
      displayName: true,
    },
  },
  images: {
    select: {
      id: true,
      url: true,
      position: true,
    },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.CommentInclude;

type CommentWithRelations = Prisma.CommentGetPayload<{
  include: typeof COMMENT_INCLUDE;
}>;

// Maps Prisma's `user` relation to `author` and exposes ordered `images: [{ id, url }]`.
// Legacy `imageUrl` mirrors the first image (or null) while clients migrate.
function formatComment({ user, images, ...comment }: CommentWithRelations) {
  const orderedImages = images.map(({ id, url }) => ({ id, url }));
  return {
    ...comment,
    imageUrl: orderedImages[0]?.url ?? null,
    images: orderedImages,
    author: user,
  };
}

@Injectable()
export class CommentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListCommentsQuery) {
    // Not paginated: a reply thread needs all comments of one post to walk parent links depth-first.
    // Safety cap prevents unbounded memory use if a table ever grows very large.
    const comments = await this.prisma.comment.findMany({
      where: query.postId ? { postId: query.postId } : {},
      include: COMMENT_INCLUDE,
      orderBy: { id: 'asc' },
      take: 500,
    });

    return comments.map(formatComment);
  }

  async findOne(id: number) {
    const comment = await this.prisma.comment.findUnique({
      where: { id },
      include: COMMENT_INCLUDE,
    });

    if (!comment) {
      throw new NotFoundException(`Comment ${id} not found`);
    }

    return formatComment(comment);
  }

  async create(dto: CreateCommentDto, userId: number) {
    // Run validation, comment insert, and notification insert in ONE transaction.
    return this.prisma.$transaction(async (tx) => {
      const post = await tx.post.findUnique({ where: { id: dto.postId } });
      if (!post) {
        throw new NotFoundException(`Post ${dto.postId} not found`);
      }

      // userId comes from the verified JWT, never from the client request body.
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) {
        throw new NotFoundException(`User ${userId} not found`);
      }

      // If replying to a parent comment, verify it exists (404) and belongs to the same post (400).
      let parentAuthorId: number | null = null;
      if (dto.parentId !== undefined && dto.parentId !== null) {
        const parent = await tx.comment.findUnique({
          where: { id: dto.parentId },
        });
        if (!parent) {
          throw new NotFoundException(`Parent comment ${dto.parentId} not found`);
        }
        if (parent.postId !== dto.postId) {
          throw new BadRequestException(
            `Parent comment ${dto.parentId} belongs to a different post`,
          );
        }
        parentAuthorId = parent.userId;
      }

      const created = await tx.comment.create({
        data: {
          postId: dto.postId,
          userId,
          parentId: dto.parentId ?? null,
          content: dto.content,
        },
        include: COMMENT_INCLUDE,
      });

      // Notify only one recipient and never notify yourself:
      // - reply -> parent comment author (even if they also authored the post)
      // - top-level comment -> post author
      if (parentAuthorId !== null) {
        if (parentAuthorId !== userId) {
          await tx.notification.create({
            data: {
              userId: parentAuthorId,
              type: NotificationType.REPLY_TO_COMMENT,
              actorId: userId,
              postId: dto.postId,
              commentId: created.id,
            },
          });
        }
      } else if (post.userId !== userId) {
        await tx.notification.create({
          data: {
            userId: post.userId,
            type: NotificationType.COMMENT_ON_POST,
            actorId: userId,
            postId: dto.postId,
            commentId: created.id,
          },
        });
      }

      return formatComment(created);
    });
  }

  async update(id: number, dto: UpdateCommentDto, user: AuthUser) {
    const comment = await this.findOne(id);
    // Only the author may edit their own comment (not even a moderator).
    if (comment.userId !== user.id) {
      throw new ForbiddenException('You can only edit your own comments');
    }

    const updated = await this.prisma.comment.update({
      where: { id },
      data: {
        content: dto.content,
      },
      include: COMMENT_INCLUDE,
    });

    return formatComment(updated);
  }

  async addImages(
    id: number,
    files: Express.Multer.File[] | undefined,
    user: AuthUser,
  ) {
    // Validate every file's magic bytes before saving any file to disk.
    const { files: validatedFiles, extensions } =
      await validateImageBatch(files);

    const savedUrls: string[] = [];
    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const comment = await tx.comment.findUnique({
          where: { id },
          include: COMMENT_INCLUDE,
        });
        if (!comment) {
          throw new NotFoundException(`Comment ${id} not found`);
        }
        // Only the comment's owner may upload images (never a moderator).
        if (comment.userId !== user.id) {
          throw new ForbiddenException(
            'You can only upload images to your own comments',
          );
        }

        if (comment.images.length + validatedFiles.length > MAX_COMMENT_IMAGES) {
          throw new BadRequestException(
            `A comment can have at most ${MAX_COMMENT_IMAGES} images.`,
          );
        }

        const lastPosition =
          comment.images.length > 0
            ? comment.images[comment.images.length - 1].position
            : -1;

        for (let i = 0; i < validatedFiles.length; i++) {
          const url = saveImageFile(validatedFiles[i].buffer, extensions[i]);
          savedUrls.push(url);
          await tx.commentImage.create({
            data: {
              commentId: id,
              url,
              position: lastPosition + 1 + i,
            },
          });
        }

        const firstImageUrl = comment.images[0]?.url ?? savedUrls[0] ?? null;
        return tx.comment.update({
          where: { id },
          data: { imageUrl: firstImageUrl },
          include: COMMENT_INCLUDE,
        });
      });

      return formatComment(updated);
    } catch (error) {
      // Remove any newly saved files if the DB transaction failed.
      for (const url of savedUrls) {
        deleteImageFile(url);
      }
      throw error;
    }
  }

  // Deprecated single-image endpoint wrapper; routes through the multi-image logic.
  async setImage(
    id: number,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    return this.addImages(id, file ? [file] : [], user);
  }

  async removeImage(commentId: number, imageId: number, user: AuthUser) {
    // Delete the DB row first and only unlink the file after the transaction succeeds.
    const removedUrl = await this.prisma.$transaction(async (tx) => {
      const comment = await tx.comment.findUnique({
        where: { id: commentId },
        include: {
          images: {
            select: { id: true, url: true, position: true },
            orderBy: [{ position: 'asc' }, { id: 'asc' }],
          },
        },
      });
      if (!comment) {
        throw new NotFoundException(`Comment ${commentId} not found`);
      }
      // Only the comment's owner may remove images (never a moderator).
      if (comment.userId !== user.id) {
        throw new ForbiddenException(
          'You can only remove images from your own comments',
        );
      }

      const target = comment.images.find((img) => img.id === imageId);
      if (!target) {
        throw new NotFoundException(
          `Image ${imageId} not found on comment ${commentId}`,
        );
      }

      await tx.commentImage.delete({ where: { id: imageId } });

      const remainingFirst = comment.images.find((img) => img.id !== imageId);
      await tx.comment.update({
        where: { id: commentId },
        data: { imageUrl: remainingFirst?.url ?? null },
      });

      return target.url;
    });

    deleteImageFile(removedUrl);
  }

  async remove(id: number, user: AuthUser) {
    const comment = await this.findOne(id);
    // The author or a moderator may delete a comment.
    if (comment.userId !== user.id && user.role !== 'moderator') {
      throw new ForbiddenException('You can only delete your own comments');
    }

    // Collect image URLs for this comment and all nested replies before cascade delete removes them.
    const postComments = await this.prisma.comment.findMany({
      where: { postId: comment.postId },
      select: {
        id: true,
        parentId: true,
        imageUrl: true,
        images: { select: { url: true } },
      },
    });
    const toRemove = new Set<number>([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const row of postComments) {
        if (
          row.parentId !== null &&
          toRemove.has(row.parentId) &&
          !toRemove.has(row.id)
        ) {
          toRemove.add(row.id);
          grew = true;
        }
      }
    }

    const filesToDelete = new Set<string>();
    for (const row of postComments) {
      if (!toRemove.has(row.id)) continue;
      if (row.imageUrl) filesToDelete.add(row.imageUrl);
      for (const img of row.images ?? []) {
        filesToDelete.add(img.url);
      }
    }

    // Delete the DB row first so files are never removed if the DB delete fails.
    await this.prisma.comment.delete({ where: { id } });

    for (const url of filesToDelete) {
      deleteImageFile(url);
    }
  }
}
