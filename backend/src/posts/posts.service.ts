import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePostDto } from './dto/create-post.dto.js';
import { UpdatePostDto } from './dto/update-post.dto.js';
import { ListPostsQuery } from './dto/list-posts.query.js';
import { Prisma } from '../generated/prisma/client.js';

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

    return this.prisma.post.findMany({
      where,
      orderBy: { [sortField]: sortOrder },
    });
  }

  async findOne(id: number) {
    const post = await this.prisma.post.findUnique({ where: { id } });
    if (!post) {
      throw new NotFoundException(`Post ${id} not found`);
    }
    return post;
  }

  async create(dto: CreatePostDto) {
    const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
    if (!user) {
      throw new NotFoundException(`User ${dto.userId} not found`);
    }

    return this.prisma.post.create({
      data: {
        userId: dto.userId,
        authorName: dto.authorName,
        title: dto.title,
        content: dto.content,
        category: dto.category,
        isClosed: dto.isClosed ?? false,
        ...(dto.createdAt ? { createdAt: new Date(dto.createdAt) } : {}),
      },
    });
  }

  async update(id: number, dto: UpdatePostDto) {
    await this.findOne(id);

    return this.prisma.post.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.content !== undefined ? { content: dto.content } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.isClosed !== undefined ? { isClosed: dto.isClosed } : {}),
      },
    });
  }

  async remove(id: number) {
    await this.findOne(id);
    await this.prisma.post.delete({ where: { id } });
  }
}
