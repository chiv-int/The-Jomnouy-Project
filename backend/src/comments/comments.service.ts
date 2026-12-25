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
import { Prisma } from '../generated/prisma/client.js';
import type { AuthUser } from '../auth/auth-user.js';
import {
  deleteImageFile,
  detectAllowedImageExtension,
  saveImageFile,
} from '../posts/image-storage.js';

const COMMENT_INCLUDE = {
  user: {
    select: {
      id: true,
      username: true,
      displayName: true,
    },
  },
} as const;

type CommentWithUser = Prisma.CommentGetPayload<{ include: typeof COMMENT_INCLUDE }>;

// Maps Prisma's `user` relation into the API's `author` object.
function formatComment({ user, ...comment }: CommentWithUser) {
  return {
    ...comment,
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
    // Validate that the referenced post exists.
    const post = await this.prisma.post.findUnique({ where: { id: dto.postId } });
    if (!post) {
      throw new NotFoundException(`Post ${dto.postId} not found`);
    }

    // userId comes from the verified JWT, never from the client request body.
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    // If replying to a parent comment, verify it exists (404) and belongs to the same post (400).
    if (dto.parentId !== undefined && dto.parentId !== null) {
      const parent = await this.prisma.comment.findUnique({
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
    }

    const created = await this.prisma.comment.create({
      data: {
        postId: dto.postId,
        userId,
        parentId: dto.parentId ?? null,
        content: dto.content,
      },
      include: COMMENT_INCLUDE,
    });

    return formatComment(created);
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

  async setImage(
    id: number,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    const comment = await this.findOne(id);
    if (comment.userId !== user.id) {
      throw new ForbiddenException(
        'You can only upload images to your own comments',
      );
    }

    if (!file || !file.buffer) {
      throw new BadRequestException('Image file is required');
    }

    // Validate real file bytes (not filename or Content-Type header).
    const ext = await detectAllowedImageExtension(file.buffer);
    if (!ext) {
      throw new BadRequestException(
        'Only PNG, JPEG, and WebP images are allowed',
      );
    }

    const imageUrl = saveImageFile(file.buffer, ext);
    const updated = await this.prisma.comment.update({
      where: { id },
      data: { imageUrl },
      include: COMMENT_INCLUDE,
    });

    deleteImageFile(comment.imageUrl);
    return formatComment(updated);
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
      select: { id: true, parentId: true, imageUrl: true },
    });
    const toRemove = new Set<number>([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const row of postComments) {
        if (row.parentId !== null && toRemove.has(row.parentId) && !toRemove.has(row.id)) {
          toRemove.add(row.id);
          grew = true;
        }
      }
    }

    // Cascade delete in PostgreSQL removes all replies to this comment as well.
    await this.prisma.comment.delete({ where: { id } });

    for (const row of postComments) {
      if (toRemove.has(row.id)) {
        deleteImageFile(row.imageUrl);
      }
    }
  }
}
