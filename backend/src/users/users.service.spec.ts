import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import argon2 from 'argon2';
import { UsersService } from './users.service.js';
import { UpdateMeDto } from './dto/update-me.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { UsernameAvailableQuery } from './dto/username-available.query.js';
import { asPrismaService, createPrismaMock } from '../testing/prisma-mock.js';
import { DARA, MOD, SOPHEA, makeP2002Error } from '../testing/fixtures.js';

const DARA_ME = {
  id: DARA.id,
  username: DARA.username,
  displayName: 'Dara',
  role: 'member' as const,
  phone: null,
};

describe('Account settings DTOs', () => {
  it('normalizes username and strips spaces/dashes from phone in UpdateMeDto', async () => {
    const dto = plainToInstance(UpdateMeDto, {
      displayName: '  Dara New  ',
      username: '  Dara_99 ',
      phone: '+855 12-345-678',
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
    expect(dto.displayName).toBe('Dara New');
    expect(dto.username).toBe('dara_99');
    expect(dto.phone).toBe('+85512345678');
  });

  it('turns empty string or null phone into null', async () => {
    const emptyDto = plainToInstance(UpdateMeDto, { phone: '' });
    const nullDto = plainToInstance(UpdateMeDto, { phone: null });
    expect(await validate(emptyDto)).toHaveLength(0);
    expect(await validate(nullDto)).toHaveLength(0);
    expect(emptyDto.phone).toBeNull();
    expect(nullDto.phone).toBeNull();
  });

  it('rejects invalid username format and invalid phone format', async () => {
    const badUsername = plainToInstance(UpdateMeDto, { username: 'a!' });
    const badPhone = plainToInstance(UpdateMeDto, { phone: '12345' });
    const badQuery = plainToInstance(UsernameAvailableQuery, {
      username: 'bad name!',
    });

    expect((await validate(badUsername)).some((e) => e.property === 'username')).toBe(true);
    expect((await validate(badPhone)).some((e) => e.property === 'phone')).toBe(true);
    expect((await validate(badQuery)).some((e) => e.property === 'username')).toBe(true);
  });

  it('rejects newPassword that is too short or lacks a number', async () => {
    const tooShort = plainToInstance(ChangePasswordDto, {
      currentPassword: 'member123',
      newPassword: 'abc1',
    });
    const noDigit = plainToInstance(ChangePasswordDto, {
      currentPassword: 'member123',
      newPassword: 'longpassword',
    });

    expect((await validate(tooShort)).some((e) => e.property === 'newPassword')).toBe(true);
    expect((await validate(noDigit)).some((e) => e.property === 'newPassword')).toBe(true);
  });
});

describe('UsersService account settings, privacy & bans', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: UsersService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new UsersService(asPrismaService(prisma));
  });

  it('never selects phone, email, or passwordHash on public findOne/findAll', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: DARA.id,
      username: DARA.username,
      displayName: 'Dara',
      role: 'member',
    });
    prisma.user.findMany.mockResolvedValue([]);

    const publicUser = await service.findOne(DARA.id);
    await service.findAll({ q: 'da' });

    expect(publicUser).not.toHaveProperty('phone');
    expect(publicUser).not.toHaveProperty('email');
    expect(publicUser).not.toHaveProperty('passwordHash');

    for (const sel of [
      prisma.user.findUnique.mock.calls[0]?.[0]?.select,
      prisma.user.findMany.mock.calls[0]?.[0]?.select,
    ]) {
      expect(sel).toEqual({
        id: true,
        username: true,
        displayName: true,
        role: true,
      });
    }
  });

  it('throws 404 when findOne or getMe misses', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    await expect(service.getMe(999)).rejects.toThrow(NotFoundException);
  });

  it('returns phone only on getMe', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...DARA_ME,
      phone: '+85512345678',
    });

    const me = await service.getMe(DARA.id);
    expect(me).toEqual({ ...DARA_ME, phone: '+85512345678' });
  });

  it('rejects empty body on updateMe with 400', async () => {
    await expect(service.updateMe(DARA.id, {})).rejects.toThrow(
      new BadRequestException('Provide at least one field to update'),
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('rejects taken username or phone with 409 and allows own current username', async () => {
    // Taken username
    prisma.user.findUnique
      .mockResolvedValueOnce(DARA_ME)
      .mockResolvedValueOnce({ id: SOPHEA.id });
    await expect(service.updateMe(DARA.id, { username: 'sophea' })).rejects.toThrow(
      new ConflictException('That username is already taken.'),
    );
    expect(prisma.user.update).not.toHaveBeenCalled();

    // Taken phone
    prisma.user.findUnique
      .mockResolvedValueOnce(DARA_ME)
      .mockResolvedValueOnce({ id: SOPHEA.id });
    await expect(
      service.updateMe(DARA.id, { phone: '+85512345678' }),
    ).rejects.toThrow(
      new ConflictException(
        'This phone number is already connected to another account.',
      ),
    );
    expect(prisma.user.update).not.toHaveBeenCalled();

    // Own username allowed
    prisma.user.findUnique.mockResolvedValueOnce(DARA_ME);
    prisma.user.update.mockResolvedValueOnce(DARA_ME);
    const own = await service.updateMe(DARA.id, { username: 'dara' });
    expect(own.username).toBe('dara');
  });

  it('maps Prisma P2002 race condition to 409 for username and phone', async () => {
    // Race on username
    prisma.user.findUnique
      .mockResolvedValueOnce(DARA_ME)
      .mockResolvedValueOnce(null);
    prisma.user.update.mockRejectedValueOnce(makeP2002Error(['username']));
    await expect(
      service.updateMe(DARA.id, { username: 'raced_name' }),
    ).rejects.toThrow(new ConflictException('That username is already taken.'));

    // Race on phone
    prisma.user.findUnique
      .mockResolvedValueOnce(DARA_ME)
      .mockResolvedValueOnce(null);
    prisma.user.update.mockRejectedValueOnce(makeP2002Error(['phone']));
    await expect(
      service.updateMe(DARA.id, { phone: '+85512345678' }),
    ).rejects.toThrow(
      new ConflictException(
        'This phone number is already connected to another account.',
      ),
    );
  });

  it('returns available=true for current user own username and false for another user', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce({ id: DARA.id })
      .mockResolvedValueOnce({ id: SOPHEA.id });

    expect(await service.isUsernameAvailable(DARA.id, 'dara')).toEqual({
      available: true,
    });
    expect(await service.isUsernameAvailable(DARA.id, 'sophea')).toEqual({
      available: false,
    });
  });

  it('verifies currentPassword with argon2 and hashes newPassword on changePassword', async () => {
    const existingHash = await argon2.hash('member123');
    prisma.user.findUnique.mockResolvedValue({
      id: DARA.id,
      passwordHash: existingHash,
    });
    prisma.user.update.mockResolvedValue({});

    await expect(
      service.changePassword(DARA.id, {
        currentPassword: 'wrongpassword',
        newPassword: 'newpassword1',
      }),
    ).rejects.toThrow(new BadRequestException('Current password is incorrect.'));

    await expect(
      service.changePassword(DARA.id, {
        currentPassword: 'member123',
        newPassword: 'member123',
      }),
    ).rejects.toThrow(BadRequestException);

    await service.changePassword(DARA.id, {
      currentPassword: 'member123',
      newPassword: 'newpassword1',
    });

    const savedHash = prisma.user.update.mock.calls[0]?.[0]?.data?.passwordHash;
    expect(typeof savedHash).toBe('string');
    expect(savedHash).not.toBe('newpassword1');
    expect(await argon2.verify(savedHash, 'newpassword1')).toBe(true);
  });

  it('paginates public findAll (no q) in a transaction with tie-breaker and never leaks private fields', async () => {
    const publicRow = {
      id: DARA.id,
      username: DARA.username,
      displayName: 'Dara',
      role: 'member',
    };
    prisma.user.findMany.mockResolvedValue([publicRow]);
    prisma.user.count.mockResolvedValue(12);

    const page = await service.findAll({ page: 2, pageSize: 5, _sort: 'username', _order: 'desc' });
    expect(page).toEqual({ items: [publicRow], total: 12, page: 2, pageSize: 5 });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ username: 'desc' }, { id: 'asc' }],
        skip: 5,
        take: 5,
      }),
    );
    expect(prisma.user.findMany.mock.calls[0]?.[0]?.select).toEqual({
      id: true,
      username: true,
      displayName: true,
      role: true,
    });
  });

  it('lists banned users paginated via findBanned (including empty page beyond end)', async () => {
    prisma.user.findMany.mockResolvedValueOnce([{ id: SOPHEA.id, username: 'sophea' }]);
    prisma.user.count.mockResolvedValueOnce(1);
    const banned = await service.findBanned({ page: 1, pageSize: 10 });
    expect(banned).toEqual({
      items: [{ id: SOPHEA.id, username: 'sophea' }],
      total: 1,
      page: 1,
      pageSize: 10,
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isBanned: true },
        orderBy: [{ bannedAt: 'desc' }, { id: 'asc' }],
        skip: 0,
        take: 10,
      }),
    );

    prisma.user.findMany.mockResolvedValueOnce([]);
    prisma.user.count.mockResolvedValueOnce(1);
    const emptyPage = await service.findBanned({ page: 99, pageSize: 10 });
    expect(emptyPage).toEqual({ items: [], total: 1, page: 99, pageSize: 10 });
  });

  it('enforces banUser rules (no self-ban, no missing user, no banning moderator) and bans member', async () => {
    // Self-ban
    await expect(service.banUser(MOD.id, 'oops', MOD.id)).rejects.toThrow(
      new BadRequestException('You cannot ban your own account.'),
    );

    // Missing user
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(service.banUser(999, 'spam', MOD.id)).rejects.toThrow(
      new NotFoundException('User 999 not found'),
    );

    // Banning another moderator
    prisma.user.findUnique.mockResolvedValueOnce({ id: 9, role: 'moderator' });
    await expect(service.banUser(9, 'spam', MOD.id)).rejects.toThrow(
      new BadRequestException('Moderators cannot be banned.'),
    );
    expect(prisma.user.update).not.toHaveBeenCalled();

    // Success
    prisma.user.findUnique.mockResolvedValueOnce({ id: DARA.id, role: 'member' });
    prisma.user.update.mockResolvedValueOnce({
      id: DARA.id,
      username: 'dara',
      displayName: 'Dara',
      role: 'member',
      isBanned: true,
      banReason: 'Spam',
      bannedAt: new Date(),
    });
    const banned = await service.banUser(DARA.id, 'Spam', MOD.id);
    expect(banned.isBanned).toBe(true);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: DARA.id },
        data: expect.objectContaining({ isBanned: true, banReason: 'Spam' }),
      }),
    );
  });

  it('unbans a user or throws 404 when missing', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(service.unbanUser(999)).rejects.toThrow(NotFoundException);
    expect(prisma.user.update).not.toHaveBeenCalled();

    prisma.user.findUnique.mockResolvedValueOnce({ id: DARA.id });
    prisma.user.update.mockResolvedValueOnce({ id: DARA.id, isBanned: false });
    const result = await service.unbanUser(DARA.id);
    expect(result.isBanned).toBe(false);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: DARA.id },
        data: { isBanned: false, banReason: null, bannedAt: null },
      }),
    );
  });
});
