import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePostDto } from './dto/create-post.dto.js';
import { UpdatePostDto } from './dto/update-post.dto.js';
import { ListPostsQuery } from './dto/list-posts.query.js';
import { Prisma } from '../generated/prisma/client.js';
import type { AuthUser } from '../auth/auth-user.js';
import {
  deleteImageFile,
  detectAllowedImageExtension,
  saveImageFile,
} from './image-storage.js';

const AUTHOR_INCLUDE = {
  user: {
    select: {
      id: true,
      username: true,
      displayName: true,
    },
  },
} as const;

type PostWithUser = Prisma.PostGetPayload<{ include: typeof AUTHOR_INCLUDE }>;

// Maps Prisma's `user` relation into the API's `author` object.
function formatPost({ user, ...post }: PostWithUser) {
  return {
    ...post,
    author: user,
  };
}

@Injectable()
export class PostsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListPostsQuery) {
    const where: Prisma.PostWhereInput = {};

    if (query.category) {
      where.category = query.category;
    }

    if (query.userId) {
      where.userId = query.userId;
    }

    if (query.id && query.id.length > 0) {
      where.id = query.id.length === 1 ? query.id[0] : { in: query.id };
    }

    if (query.q) {
      where.OR = [
        { title: { contains: query.q, mode: 'insensitive' } },
        { content: { contains: query.q, mode: 'insensitive' } },
      ];
    }

    const sortField = query._sort ?? 'id';
    const sortOrder = query._order ?? 'desc';
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    // Run findMany and count in one transaction so items and total match the same snapshot.
    // Adding { id: 'asc' } keeps page order deterministic when two rows tie on the sort field.
    const [posts, total] = await this.prisma.$transaction([
      this.prisma.post.findMany({
        where,
        include: AUTHOR_INCLUDE,
        orderBy: [{ [sortField]: sortOrder }, { id: 'asc' }],
        skip,
        take: pageSize,
      }),
      this.prisma.post.count({ where }),
    ]);

    return {
      items: posts.map(formatPost),
      total,
      page,
      pageSize,
    };
  }

  async findOne(id: number) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      include: AUTHOR_INCLUDE,
    });
    if (!post) {
      throw new NotFoundException(`Post ${id} not found`);
    }
    return formatPost(post);
  }

  async create(dto: CreatePostDto, userId: number) {
    // userId comes from the verified JWT, never from the client request body.
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const created = await this.prisma.post.create({
      data: {
        userId,
        title: dto.title,
        content: dto.content,
        category: dto.category,
        isClosed: dto.isClosed ?? false,
        ...(dto.createdAt ? { createdAt: new Date(dto.createdAt) } : {}),
      },
      include: AUTHOR_INCLUDE,
    });

    return formatPost(created);
  }

  async update(id: number, dto: UpdatePostDto, user: AuthUser) {
    const post = await this.findOne(id);
    // Only the author may edit their own post (not even a moderator).
    if (post.userId !== user.id) {
      throw new ForbiddenException('You can only edit your own posts');
    }

    const updated = await this.prisma.post.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.content !== undefined ? { content: dto.content } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.isClosed !== undefined ? { isClosed: dto.isClosed } : {}),
      },
      include: AUTHOR_INCLUDE,
    });

    return formatPost(updated);
  }

  async setImage(
    id: number,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    const post = await this.findOne(id);
    if (post.userId !== user.id) {
      throw new ForbiddenException('You can only upload images to your own posts');
    }

    if (!file || !file.buffer) {
      throw new BadRequestException('Image file is required');
    }

    // Validate real file bytes (not filename or Content-Type header).
    const ext = await detectAllowedImageExtension(file.buffer);
    if (!ext) {
      throw new BadRequestException('Only PNG, JPEG, and WebP images are allowed');
    }

    const imageUrl = saveImageFile(file.buffer, ext);
    const updated = await this.prisma.post.update({
      where: { id },
      data: { imageUrl },
      include: AUTHOR_INCLUDE,
    });

    deleteImageFile(post.imageUrl);
    return formatPost(updated);
  }

  async remove(id: number, user: AuthUser) {
    const post = await this.findOne(id);
    // The author or a moderator may delete a post.
    if (post.userId !== user.id && user.role !== 'moderator') {
      throw new ForbiddenException('You can only delete your own posts');
    }

    // Collect comment image URLs before cascade delete removes the comments.
    const postComments = await this.prisma.comment.findMany({
      where: { postId: id, imageUrl: { not: null } },
      select: { imageUrl: true },
    });

    await this.prisma.post.delete({ where: { id } });
    deleteImageFile(post.imageUrl);
    for (const comment of postComments) {
      deleteImageFile(comment.imageUrl);
    }
  }
}
