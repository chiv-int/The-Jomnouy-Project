import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PinsService } from './pins.service.js';
import { asPrismaService, createPrismaMock } from '../testing/prisma-mock.js';
import {
  DARA,
  SOPHEA,
  makeP2002Error,
  makePin,
  makePost,
} from '../testing/fixtures.js';

describe('PinsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: PinsService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new PinsService(asPrismaService(prisma));
  });

  it('lists pins filtered by userId when provided', async () => {
    // Arrange
    const pin = makePin();
    prisma.pin.findMany.mockResolvedValue([pin]);

    // Act
    const result = await service.findAll({ userId: DARA.id });

    // Assert
    expect(result).toEqual([pin]);
    expect(prisma.pin.findMany).toHaveBeenCalledWith({
      where: { userId: DARA.id },
      select: { id: true, userId: true, postId: true },
      orderBy: { id: 'asc' },
      take: 500,
    });
  });

  it('creates a pin using userId from the verified token', async () => {
    // Arrange
    const created = makePin({ id: 7, userId: DARA.id, postId: 10 });
    prisma.user.findUnique.mockResolvedValue({ id: DARA.id });
    prisma.post.findUnique.mockResolvedValue(makePost({ id: 10 }));
    prisma.pin.findUnique.mockResolvedValue(null);
    prisma.pin.create.mockResolvedValue(created);

    // Act
    const result = await service.create({ postId: 10 }, DARA.id);

    // Assert
    expect(result).toEqual(created);
    expect(prisma.pin.create).toHaveBeenCalledWith({
      data: { userId: DARA.id, postId: 10 },
      select: { id: true, userId: true, postId: true },
    });
  });

  it('throws 404 when pinning as a missing user', async () => {
    // Arrange
    prisma.user.findUnique.mockResolvedValue(null);

    // Act & Assert
    await expect(service.create({ postId: 10 }, 999)).rejects.toThrow(
      new NotFoundException('User 999 not found'),
    );
    expect(prisma.pin.create).not.toHaveBeenCalled();
  });

  it('throws 404 when pinning a missing post', async () => {
    // Arrange
    prisma.user.findUnique.mockResolvedValue({ id: DARA.id });
    prisma.post.findUnique.mockResolvedValue(null);

    // Act & Assert
    await expect(service.create({ postId: 999 }, DARA.id)).rejects.toThrow(
      new NotFoundException('Post 999 not found'),
    );
    expect(prisma.pin.create).not.toHaveBeenCalled();
  });

  it('rejects duplicate pin found before insert with 400', async () => {
    // Arrange
    prisma.user.findUnique.mockResolvedValue({ id: DARA.id });
    prisma.post.findUnique.mockResolvedValue(makePost({ id: 10 }));
    prisma.pin.findUnique.mockResolvedValue(makePin({ postId: 10 }));

    // Act & Assert
    await expect(service.create({ postId: 10 }, DARA.id)).rejects.toThrow(
      new BadRequestException(`Post 10 is already pinned by user ${DARA.id}`),
    );
    expect(prisma.pin.create).not.toHaveBeenCalled();
  });

  // TEST-FIRST EXAMPLE: reveals a gap in PinsService.create when two requests race past findUnique.
  it('maps Prisma P2002 race condition on duplicate pin to ConflictException (409)', async () => {
    // Arrange
    prisma.user.findUnique.mockResolvedValue({ id: DARA.id });
    prisma.post.findUnique.mockResolvedValue(makePost({ id: 10 }));
    prisma.pin.findUnique.mockResolvedValue(null);
    prisma.pin.create.mockRejectedValue(makeP2002Error(['userId', 'postId']));

    // Act & Assert
    await expect(service.create({ postId: 10 }, DARA.id)).rejects.toThrow(
      new ConflictException('Post 10 is already pinned by user 1'),
    );
  });

  it('forbids another user from deleting someone else’s pin (403)', async () => {
    // Arrange
    prisma.pin.findUnique.mockResolvedValue(makePin({ id: 1, userId: DARA.id }));

    // Act & Assert
    await expect(service.remove(1, SOPHEA)).rejects.toThrow(
      new ForbiddenException('You can only remove your own pins'),
    );
    expect(prisma.pin.delete).not.toHaveBeenCalled();

    // Owner succeeds
    await service.remove(1, DARA);
    expect(prisma.pin.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });

  it('throws 404 when removing a missing pin', async () => {
    // Arrange
    prisma.pin.findUnique.mockResolvedValue(null);

    // Act & Assert
    await expect(service.remove(999, DARA)).rejects.toThrow(
      new NotFoundException('Pin 999 not found'),
    );
    expect(prisma.pin.delete).not.toHaveBeenCalled();
  });
});
