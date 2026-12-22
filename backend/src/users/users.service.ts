import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { ListUsersQuery } from './dto/list-users.query.js';
import { ListBannedUsersQuery } from './dto/list-banned-users.query.js';
import { UpdateMeDto } from './dto/update-me.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';

// Public user fields: NEVER include phone, email, or passwordHash.
const USER_PUBLIC_SELECT = {
  id: true,
  username: true,
  displayName: true,
  role: true,
} as const;

// Private account settings fields: ONLY returned by GET /users/me and PATCH /users/me.
const USER_ME_SELECT = {
  id: true,
  username: true,
  displayName: true,
  role: true,
  phone: true,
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

    const sortField = query._sort ?? 'id';
    const sortOrder = query._order ?? 'asc';
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    // Run findMany and count in one transaction so items and total match the same snapshot.
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        select: USER_PUBLIC_SELECT,
        orderBy: [{ [sortField]: sortOrder }, { id: 'asc' }],
        skip,
        take: pageSize,
      }),
      this.prisma.user.count(),
    ]);

    return { items, total, page, pageSize };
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

  async getMe(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_ME_SELECT,
    });

    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    return user;
  }

  async isUsernameAvailable(userId: number, username: string) {
    const existing = await this.prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });

    // Current user's own username counts as available for them.
    return { available: !existing || existing.id === userId };
  }

  // Moderator-only paginated list of banned accounts (never returned on public /users endpoints).
  async findBanned(query: ListBannedUsersQuery = {}) {
    const where: Prisma.UserWhereInput = { isBanned: true };
    const sortField = query._sort ?? 'bannedAt';
    const sortOrder = query._order ?? 'desc';
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          username: true,
          displayName: true,
          role: true,
          banReason: true,
          bannedAt: true,
        },
        orderBy: [{ [sortField]: sortOrder }, { id: 'asc' }],
        skip,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  async banUser(targetId: number, reason: string | undefined, actorId: number) {
    if (targetId === actorId) {
      throw new BadRequestException('You cannot ban your own account.');
    }
    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, role: true },
    });
    if (!target) {
      throw new NotFoundException(`User ${targetId} not found`);
    }
    if (target.role === 'moderator') {
      throw new BadRequestException('Moderators cannot be banned.');
    }
    return this.prisma.user.update({
      where: { id: targetId },
      data: {
        isBanned: true,
        banReason: reason || 'Violated community rules',
        bannedAt: new Date(),
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        role: true,
        isBanned: true,
        banReason: true,
        bannedAt: true,
      },
    });
  }

  async unbanUser(targetId: number) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true },
    });
    if (!target) {
      throw new NotFoundException(`User ${targetId} not found`);
    }
    return this.prisma.user.update({
      where: { id: targetId },
      data: {
        isBanned: false,
        banReason: null,
        bannedAt: null,
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        role: true,
        isBanned: true,
        banReason: true,
        bannedAt: true,
      },
    });
  }

  async updateMe(userId: number, dto: UpdateMeDto) {
    const hasDisplayName = dto.displayName !== undefined;
    const hasUsername = dto.username !== undefined;
    const hasPhone = dto.phone !== undefined;

    if (!hasDisplayName && !hasUsername && !hasPhone) {
      throw new BadRequestException('Provide at least one field to update');
    }

    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_ME_SELECT,
    });
    if (!current) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    // Check username uniqueness (sending your own current username is allowed).
    if (hasUsername && dto.username !== current.username) {
      const takenBy = await this.prisma.user.findUnique({
        where: { username: dto.username },
        select: { id: true },
      });
      if (takenBy && takenBy.id !== userId) {
        throw new ConflictException('That username is already taken.');
      }
    }

    // Check phone uniqueness when setting a non-null phone number.
    if (hasPhone && dto.phone !== null && dto.phone !== current.phone) {
      const usedBy = await this.prisma.user.findUnique({
        where: { phone: dto.phone },
        select: { id: true },
      });
      if (usedBy && usedBy.id !== userId) {
        throw new ConflictException(
          'This phone number is already connected to another account.',
        );
      }
    }

    const data: Prisma.UserUpdateInput = {};
    if (hasDisplayName) data.displayName = dto.displayName;
    if (hasUsername) data.username = dto.username;
    if (hasPhone) data.phone = dto.phone;

    try {
      return await this.prisma.user.update({
        where: { id: userId },
        data,
        select: USER_ME_SELECT,
      });
    } catch (error) {
      // Catch concurrent unique-constraint races so two simultaneous updates never return 500.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const metaText = JSON.stringify(error.meta ?? '').toLowerCase();
        if (metaText.includes('phone')) {
          throw new ConflictException(
            'This phone number is already connected to another account.',
          );
        }
        throw new ConflictException('That username is already taken.');
      }
      throw error;
    }
  }

  async changePassword(userId: number, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const matches = await this.passwordMatches(
      user.passwordHash,
      dto.currentPassword,
    );
    if (!matches) {
      throw new BadRequestException('Current password is incorrect.');
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        'New password must be different from your current password.',
      );
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await argon2.hash(dto.newPassword) },
    });
  }

  private async passwordMatches(hash: string, password: string) {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }
}
