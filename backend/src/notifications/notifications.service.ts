import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { ListNotificationsQuery } from './dto/list-notifications.query.js';

// Shared public select so notifications never leak email, phone, passwordHash, or reporter info.
export const NOTIFICATION_SELECT = {
  id: true,
  type: true,
  message: true,
  readAt: true,
  createdAt: true,
  actor: {
    select: {
      id: true,
      username: true,
      displayName: true,
    },
  },
  post: {
    select: {
      id: true,
      title: true,
    },
  },
  comment: {
    select: {
      id: true,
      content: true,
    },
  },
} satisfies Prisma.NotificationSelect;

export type SelectedNotification = Prisma.NotificationGetPayload<{
  select: typeof NOTIFICATION_SELECT;
}>;

const COMMENT_PREVIEW_MAX = 80;

export function formatNotification(row: SelectedNotification) {
  return {
    id: row.id,
    type: row.type,
    message: row.message,
    readAt: row.readAt,
    createdAt: row.createdAt,
    actor: row.actor,
    post: row.post,
    comment: row.comment
      ? {
          id: row.comment.id,
          content: row.comment.content.slice(0, COMMENT_PREVIEW_MAX),
        }
      : null,
  };
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllForUser(userId: number, query: ListNotificationsQuery) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    const where: Prisma.NotificationWhereInput = { userId };

    // One transaction keeps items, total, and unreadCount consistent in the same snapshot.
    const [rows, total, unreadCount] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        select: NOTIFICATION_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: pageSize,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    return {
      items: rows.map(formatNotification),
      total,
      page,
      pageSize,
      unreadCount,
    };
  }

  async unreadCount(userId: number) {
    const count = await this.prisma.notification.count({
      where: { userId, readAt: null },
    });
    return { count };
  }

  async markAllRead(userId: number) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  async markRead(id: number, userId: number) {
    // Always query by both id AND userId so another user's notification returns 404 (never 403).
    const existing = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: NOTIFICATION_SELECT,
    });
    if (!existing) {
      throw new NotFoundException(`Notification ${id} not found`);
    }
    if (existing.readAt !== null) {
      return formatNotification(existing);
    }

    const updated = await this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date() },
      select: NOTIFICATION_SELECT,
    });
    return formatNotification(updated);
  }

  async remove(id: number, userId: number) {
    const result = await this.prisma.notification.deleteMany({
      where: { id, userId },
    });
    if (result.count === 0) {
      throw new NotFoundException(`Notification ${id} not found`);
    }
  }
}
