import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ReportsService } from './reports.service.js';
import { asPrismaService, createPrismaMock } from '../testing/prisma-mock.js';
import {
  DARA,
  MOD,
  makeComment,
  makeNotification,
  makePost,
  makeReport,
} from '../testing/fixtures.js';

describe('ReportsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: ReportsService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new ReportsService(asPrismaService(prisma));
  });

  it('lists paginated reports filtered by status and sort order with tie-breaker', async () => {
    // Arrange
    const report = makeReport();
    prisma.report.findMany.mockResolvedValue([report]);
    prisma.report.count.mockResolvedValue(15);

    // Act
    const result = await service.findAll({
      status: 'pending',
      _sort: 'createdAt',
      _order: 'asc',
      page: 2,
      pageSize: 5,
    });

    // Assert
    expect(result).toEqual({
      items: [report],
      total: 15,
      page: 2,
      pageSize: 5,
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.report.findMany).toHaveBeenCalledWith({
      where: { status: 'pending' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip: 5,
      take: 5,
    });
    expect(prisma.report.count).toHaveBeenCalledWith({
      where: { status: 'pending' },
    });
  });

  it('returns empty items with real total for a page beyond the end', async () => {
    prisma.report.findMany.mockResolvedValue([]);
    prisma.report.count.mockResolvedValue(3);

    const result = await service.findAll({ page: 99, pageSize: 10 });
    expect(result).toEqual({ items: [], total: 3, page: 99, pageSize: 10 });
  });

  it('returns one report or throws 404 when missing', async () => {
    // Arrange
    const report = makeReport({ id: 5 });
    prisma.report.findUnique.mockResolvedValueOnce(report).mockResolvedValueOnce(null);

    // Act & Assert
    expect(await service.findOne(5)).toEqual(report);
    await expect(service.findOne(999)).rejects.toThrow(
      new NotFoundException('Report 999 not found'),
    );
  });

  it('rejects a report with both postId and commentId or neither (400)', async () => {
    // Act & Assert
    await expect(
      service.create({ reason: 'Spam', postId: 1, commentId: 2 }, DARA.id),
    ).rejects.toThrow(
      new BadRequestException(
        'A report must target either a post or a comment, not both or neither',
      ),
    );
    await expect(
      service.create({ reason: 'Spam', postId: null, commentId: null }, DARA.id),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it('throws 404 when reporter, target post, or target comment does not exist', async () => {
    // Missing user
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.create({ reason: 'Spam', postId: 2 }, 999),
    ).rejects.toThrow(new NotFoundException('User 999 not found'));

    // Missing post
    prisma.user.findUnique.mockResolvedValueOnce({ id: DARA.id });
    prisma.post.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.create({ reason: 'Spam', postId: 999 }, DARA.id),
    ).rejects.toThrow(new NotFoundException('Post 999 not found'));

    // Missing comment
    prisma.user.findUnique.mockResolvedValueOnce({ id: DARA.id });
    prisma.comment.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.create({ reason: 'Spam', commentId: 999 }, DARA.id),
    ).rejects.toThrow(new NotFoundException('Comment 999 not found'));
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it('stores details as null when reason is Spam even if details text is passed', async () => {
    // Arrange
    prisma.user.findUnique.mockResolvedValue({ id: DARA.id });
    prisma.post.findUnique.mockResolvedValue(makePost({ id: 2 }));
    prisma.report.create.mockImplementation(({ data }) =>
      Promise.resolve(makeReport(data)),
    );

    // Act
    const created = await service.create(
      { reason: 'Spam', details: 'Ignored note', postId: 2, commentId: null },
      DARA.id,
    );

    // Assert
    expect(created.details).toBeNull();
    expect(prisma.report.create).toHaveBeenCalledWith({
      data: {
        reporterId: DARA.id,
        reason: 'Spam',
        details: null,
        postId: 2,
        commentId: null,
        status: 'pending',
      },
    });
  });

  it('stores trimmed details when reason is Other on a comment report', async () => {
    // Arrange
    prisma.user.findUnique.mockResolvedValue({ id: DARA.id });
    prisma.comment.findUnique.mockResolvedValue(makeComment({ id: 4 }));
    prisma.report.create.mockImplementation(({ data }) =>
      Promise.resolve(makeReport(data)),
    );

    // Act
    const created = await service.create(
      { reason: 'Other', details: '  Suspicious link  ', commentId: 4 },
      DARA.id,
    );

    // Assert
    expect(created.details).toBe('Suspicious link');
    expect(created.commentId).toBe(4);
    expect(created.postId).toBeNull();
  });

  it('updates report status or throws 404 when missing', async () => {
    // Arrange
    prisma.report.findUnique.mockResolvedValueOnce(makeReport({ id: 1 }));
    prisma.report.update.mockResolvedValueOnce(makeReport({ id: 1, status: 'resolved' }));

    // Act
    const updated = await service.update(1, { status: 'resolved' });

    // Assert
    expect(updated.status).toBe('resolved');
    expect(prisma.report.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { status: 'resolved' },
    });

    // Missing
    prisma.report.findUnique.mockResolvedValueOnce(null);
    await expect(service.update(999, { status: 'dismissed' })).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.report.update).toHaveBeenCalledTimes(1);
  });

  it('removes a report or throws 404 when missing', async () => {
    // Arrange
    prisma.report.findUnique.mockResolvedValueOnce(makeReport({ id: 1 }));

    // Act
    await service.remove(1);

    // Assert
    expect(prisma.report.delete).toHaveBeenCalledWith({ where: { id: 1 } });

    // Missing
    prisma.report.findUnique.mockResolvedValueOnce(null);
    await expect(service.remove(999)).rejects.toThrow(NotFoundException);
    expect(prisma.report.delete).toHaveBeenCalledTimes(1);
  });

  it('warn creates a WARNING notification without reporter info and resolves the report', async () => {
    prisma.report.findUnique.mockResolvedValueOnce(
      makeReport({ id: 1, postId: 10, commentId: null, status: 'pending' }),
    );
    prisma.post.findUnique.mockResolvedValueOnce({ id: 10, userId: DARA.id });
    prisma.notification.create.mockResolvedValueOnce(
      makeNotification({ type: 'WARNING', actor: null, message: 'Please follow board rules.' }),
    );
    prisma.report.update.mockResolvedValueOnce(makeReport({ id: 1, status: 'resolved' }));

    const result = await service.warn(1, { message: 'Please follow board rules.' }, MOD.id);

    expect(result.report.status).toBe('resolved');
    expect(result.notification.type).toBe('WARNING');
    expect(result.notification.actor).toBeNull();
    expect(result.notification).not.toHaveProperty('reporterId');
    expect(prisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          userId: DARA.id,
          type: 'WARNING',
          actorId: null,
          postId: 10,
          commentId: null,
          message: 'Please follow board rules.',
        },
      }),
    );
  });

  it('warn rejects non-pending (409), self-warning (400), and missing report/target (404)', async () => {
    prisma.report.findUnique.mockResolvedValueOnce(null);
    await expect(service.warn(999, { message: 'Valid warning' }, MOD.id)).rejects.toThrow(
      NotFoundException,
    );

    prisma.report.findUnique.mockResolvedValueOnce(
      makeReport({ id: 1, status: 'resolved' }),
    );
    await expect(service.warn(1, { message: 'Valid warning' }, MOD.id)).rejects.toThrow(
      ConflictException,
    );

    prisma.report.findUnique.mockResolvedValueOnce(
      makeReport({ id: 2, postId: 10, commentId: null, status: 'pending' }),
    );
    prisma.post.findUnique.mockResolvedValueOnce({ id: 10, userId: MOD.id });
    await expect(service.warn(2, { message: 'Valid warning' }, MOD.id)).rejects.toThrow(
      BadRequestException,
    );

    prisma.report.findUnique.mockResolvedValueOnce(
      makeReport({ id: 3, postId: null, commentId: 77, status: 'pending' }),
    );
    prisma.comment.findUnique.mockResolvedValueOnce(null);
    await expect(service.warn(3, { message: 'Valid warning' }, MOD.id)).rejects.toThrow(
      NotFoundException,
    );
  });
});
