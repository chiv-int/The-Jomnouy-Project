import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ListUsersQuery } from './dto/list-users.query.js';

const USER_PUBLIC_SELECT = {
  id: true,
  username: true,
  displayName: true,
  role: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListUsersQuery) {
    const q = query.q?.trim();

    // When ?q= is provided, match username or displayName (case-insensitive) and cap at 10 results.
    if (q) {
      return this.prisma.user.findMany({
        where: {
          OR: [
            { username: { contains: q, mode: 'insensitive' } },
            { displayName: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: USER_PUBLIC_SELECT,
        orderBy: { id: 'asc' },
        take: 10,
      });
    }

    return this.prisma.user.findMany({
      select: USER_PUBLIC_SELECT,
      orderBy: { id: 'asc' },
    });
  }

  async findOne(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: USER_PUBLIC_SELECT,
    });

    if (!user) {
      throw new NotFoundException(`User ${id} not found`);
    }

    return user;
  }
}
