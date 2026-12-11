import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePostDto } from './dto/create-post.dto.js';
import { UpdatePostDto } from './dto/update-post.dto.js';
import { ListPostsQuery } from './dto/list-posts.query.js';
import { Prisma } from '../generated/prisma/client.js';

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

    const posts = await this.prisma.post.findMany({
      where,
      include: AUTHOR_INCLUDE,
      orderBy: { [sortField]: sortOrder },
    });

    return posts.map(formatPost);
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

  async create(dto: CreatePostDto) {
    // Look up the author from userId (404 if the user does not exist).
    const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
    if (!user) {
      throw new NotFoundException(`User ${dto.userId} not found`);
    }

    const created = await this.prisma.post.create({
      data: {
        userId: dto.userId,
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

  async update(id: number, dto: UpdatePostDto) {
    await this.findOne(id);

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

  async remove(id: number) {
    await this.findOne(id);
    await this.prisma.post.delete({ where: { id } });
  }
}
