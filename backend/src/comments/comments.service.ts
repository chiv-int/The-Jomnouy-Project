import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCommentDto } from './dto/create-comment.dto.js';
import { UpdateCommentDto } from './dto/update-comment.dto.js';
import { ListCommentsQuery } from './dto/list-comments.query.js';

@Injectable()
export class CommentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListCommentsQuery) {
    return this.prisma.comment.findMany({
      where: query.postId ? { postId: query.postId } : {},
      select: {
        id: true,
        postId: true,
        userId: true,
        authorName: true,
        content: true,
      },
      orderBy: { id: 'asc' },
    });
  }

  async findOne(id: number) {
    const comment = await this.prisma.comment.findUnique({
      where: { id },
      select: {
        id: true,
        postId: true,
        userId: true,
        authorName: true,
        content: true,
      },
    });

    if (!comment) {
      throw new NotFoundException(`Comment ${id} not found`);
    }

    return comment;
  }

  async create(dto: CreateCommentDto) {
    // Validate that the referenced post exists
    const post = await this.prisma.post.findUnique({ where: { id: dto.postId } });
    if (!post) {
      throw new NotFoundException(`Post ${dto.postId} not found`);
    }

    // Validate that the referenced user exists
    const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
    if (!user) {
      throw new NotFoundException(`User ${dto.userId} not found`);
    }

    return this.prisma.comment.create({
      data: {
        postId: dto.postId,
        userId: dto.userId,
        authorName: dto.authorName,
        content: dto.content,
      },
      select: {
        id: true,
        postId: true,
        userId: true,
        authorName: true,
        content: true,
      },
    });
  }

  async update(id: number, dto: UpdateCommentDto) {
    await this.findOne(id);

    return this.prisma.comment.update({
      where: { id },
      data: {
        content: dto.content,
      },
      select: {
        id: true,
        postId: true,
        userId: true,
        authorName: true,
        content: true,
      },
    });
  }

  async remove(id: number) {
    await this.findOne(id);
    await this.prisma.comment.delete({ where: { id } });
  }
}
