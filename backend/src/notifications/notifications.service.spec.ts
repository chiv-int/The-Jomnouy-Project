import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';
import { asPrismaService, createPrismaMock } from '../testing/prisma-mock.js';
import { DARA, makeNotification } from '../testing/fixtures.js';

describe('NotificationsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: NotificationsService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new NotificationsService(asPrismaService(prisma));
  });

  it('lists paginated notifications with unreadCount and truncates comment preview to 80 chars', async () => {
    const longText = 'x'.repeat(120);
    prisma.notification.findMany.mockResolvedValue([
      makeNotification({ comment: { id: 9, content: longText } }),
    ]);
    prisma.notification.count
      .mockResolvedValueOnce(12)
      .mockResolvedValueOnce(4);

    const result = await service.findAllForUser(DARA.id, { page: 2, pageSize: 5 });

    expect(result.total).toBe(12);
    expect(result.unreadCount).toBe(4);
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(5);
    expect(result.items[0]?.comment).toEqual({
      id: 9,
      content: 'x'.repeat(80),
    });
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: DARA.id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: 5,
        take: 5,
      }),
    );
  });

  it('returns unreadCount for the caller only', async () => {
    prisma.notification.count.mockResolvedValue(3);
    expect(await service.unreadCount(DARA.id)).toEqual({ count: 3 });
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { userId: DARA.id, readAt: null },
    });
  });

  it('marks all unread notifications as read for the caller only', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 2 });
    await service.markAllRead(DARA.id);
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { userId: DARA.id, readAt: null },
      data: { readAt: expect.any(Date) },
    });
  });

  it('markRead throws 404 when missing or owned by another user, otherwise marks read', async () => {
    prisma.notification.findFirst.mockResolvedValueOnce(null);
    await expect(service.markRead(99, DARA.id)).rejects.toThrow(
      new NotFoundException('Notification 99 not found'),
    );
    expect(prisma.notification.update).not.toHaveBeenCalled();

    const alreadyRead = makeNotification({ readAt: new Date('2026-12-28T09:00:00Z') });
    prisma.notification.findFirst.mockResolvedValueOnce(alreadyRead);
    const same = await service.markRead(1, DARA.id);
    expect(same.readAt).toEqual(alreadyRead.readAt);
    expect(prisma.notification.update).not.toHaveBeenCalled();

    prisma.notification.findFirst.mockResolvedValueOnce(makeNotification({ readAt: null }));
    prisma.notification.update.mockResolvedValueOnce(
      makeNotification({ readAt: new Date('2026-12-28T10:00:00Z') }),
    );
    const updated = await service.markRead(1, DARA.id);
    expect(updated.readAt).toBeInstanceOf(Date);
    expect(prisma.notification.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1 },
        data: { readAt: expect.any(Date) },
      }),
    );
  });

  it('remove deletes only owned notification or throws 404', async () => {
    prisma.notification.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.remove(7, DARA.id)).rejects.toThrow(
      new NotFoundException('Notification 7 not found'),
    );

    prisma.notification.deleteMany.mockResolvedValueOnce({ count: 1 });
    await service.remove(7, DARA.id);
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: { id: 7, userId: DARA.id },
    });
  });
});
