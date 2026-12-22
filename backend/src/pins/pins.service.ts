import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePinDto } from './dto/create-pin.dto.js';
import { ListPinsQuery } from './dto/list-pins.query.js';
import type { AuthUser } from '../auth/auth-user.js';

@Injectable()
export class PinsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListPinsQuery) {
    // Not paginated: pinned-first board ordering needs all of one user's pins at once.
    // Safety cap prevents unbounded responses if a user pins hundreds of posts.
    return this.prisma.pin.findMany({
      where: query.userId ? { userId: query.userId } : {},
      select: {
        id: true,
        userId: true,
        postId: true,
      },
      orderBy: { id: 'asc' },
      take: 500,
    });
  }

  async create(dto: CreatePinDto, userId: number) {
    // userId comes from the verified JWT, never from the client request body.
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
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
          userId,
          postId: dto.postId,
        },
      },
    });

    if (existing) {
      throw new BadRequestException(
        `Post ${dto.postId} is already pinned by user ${userId}`,
      );
    }

    try {
      return await this.prisma.pin.create({
        data: {
          userId,
          postId: dto.postId,
        },
        select: {
          id: true,
          userId: true,
          postId: true,
        },
      });
    } catch (error) {
      // Catch concurrent unique-constraint races so two simultaneous pin requests never return 500.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `Post ${dto.postId} is already pinned by user ${userId}`,
        );
      }
      throw error;
    }
  }

  async remove(id: number, user: AuthUser) {
    const pin = await this.prisma.pin.findUnique({ where: { id } });
    if (!pin) {
      throw new NotFoundException(`Pin ${id} not found`);
    }
    // Only the user who created the pin may remove it.
    if (pin.userId !== user.id) {
      throw new ForbiddenException('You can only remove your own pins');
    }

    await this.prisma.pin.delete({ where: { id } });
  }
}
