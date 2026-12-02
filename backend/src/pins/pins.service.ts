import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePinDto } from './dto/create-pin.dto.js';
import { ListPinsQuery } from './dto/list-pins.query.js';

@Injectable()
export class PinsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListPinsQuery) {
    return this.prisma.pin.findMany({
      where: query.userId ? { userId: query.userId } : {},
      select: {
        id: true,
        userId: true,
        postId: true,
      },
      orderBy: { id: 'asc' },
    });
  }

  async create(dto: CreatePinDto) {
    // Verify user exists
    const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
    if (!user) {
      throw new NotFoundException(`User ${dto.userId} not found`);
    }

    // Verify post exists
    const post = await this.prisma.post.findUnique({ where: { id: dto.postId } });
    if (!post) {
      throw new NotFoundException(`Post ${dto.postId} not found`);
    }

    // Check if the post is already pinned by this user
    const existing = await this.prisma.pin.findUnique({
      where: {
        userId_postId: {
          userId: dto.userId,
          postId: dto.postId,
        },
      },
    });

    if (existing) {
      throw new BadRequestException(
        `Post ${dto.postId} is already pinned by user ${dto.userId}`,
      );
    }

    return this.prisma.pin.create({
      data: {
        userId: dto.userId,
        postId: dto.postId,
      },
      select: {
        id: true,
        userId: true,
        postId: true,
      },
    });
  }

  async remove(id: number) {
    const pin = await this.prisma.pin.findUnique({ where: { id } });
    if (!pin) {
      throw new NotFoundException(`Pin ${id} not found`);
    }

    await this.prisma.pin.delete({ where: { id } });
  }
}
