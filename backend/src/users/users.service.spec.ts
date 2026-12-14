import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import argon2 from 'argon2';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from './users.service.js';
import { UpdateMeDto } from './dto/update-me.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { UsernameAvailableQuery } from './dto/username-available.query.js';

function createPrismaMock() {
  return {
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  };
}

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

describe('UsersService account settings & privacy', () => {
  it('never selects phone, email, or passwordHash on public findOne/findAll', async () => {
    const prisma = createPrismaMock();
    prisma.user.findUnique.mockResolvedValue({
      id: 1,
      username: 'dara',
      displayName: 'Dara',
      role: 'member',
    });
    prisma.user.findMany.mockResolvedValue([]);

    const service = new UsersService(prisma as unknown as PrismaService);
    const publicUser = await service.findOne(1);
    await service.findAll({});

    expect(publicUser).not.toHaveProperty('phone');
    expect(publicUser).not.toHaveProperty('email');
    expect(publicUser).not.toHaveProperty('passwordHash');

    const findOneSelect = prisma.user.findUnique.mock.calls[0]?.[0]?.select;
    const findAllSelect = prisma.user.findMany.mock.calls[0]?.[0]?.select;
    for (const sel of [findOneSelect, findAllSelect]) {
      expect(sel).toEqual({
        id: true,
        username: true,
        displayName: true,
        role: true,
      });
    }
  });

  it('returns phone only on getMe', async () => {
    const prisma = createPrismaMock();
    prisma.user.findUnique.mockResolvedValue({
      id: 1,
      username: 'dara',
      displayName: 'Dara',
      role: 'member',
      phone: '+85512345678',
    });

    const service = new UsersService(prisma as unknown as PrismaService);
    const me = await service.getMe(1);
    expect(me).toEqual({
      id: 1,
      username: 'dara',
      displayName: 'Dara',
      role: 'member',
      phone: '+85512345678',
    });
  });

  it('rejects empty body on updateMe with 400', async () => {
    const prisma = createPrismaMock();
    const service = new UsersService(prisma as unknown as PrismaService);
    await expect(service.updateMe(1, {})).rejects.toThrow(BadRequestException);
  });

  it('rejects taken username with 409 and allows own current username', async () => {
    const prisma = createPrismaMock();
    prisma.user.findUnique
      .mockResolvedValueOnce({
        id: 1,
        username: 'dara',
        displayName: 'Dara',
        role: 'member',
        phone: null,
      })
      .mockResolvedValueOnce({ id: 2 });

    const service = new UsersService(prisma as unknown as PrismaService);
    await expect(service.updateMe(1, { username: 'sophea' })).rejects.toThrow(
      new ConflictException('That username is already taken.'),
    );

    prisma.user.findUnique.mockResolvedValueOnce({
      id: 1,
      username: 'dara',
      displayName: 'Dara',
      role: 'member',
      phone: null,
    });
    prisma.user.update.mockResolvedValueOnce({
      id: 1,
      username: 'dara',
      displayName: 'Dara',
      role: 'member',
      phone: null,
    });
    const own = await service.updateMe(1, { username: 'dara' });
    expect(own.username).toBe('dara');
  });

  it('maps Prisma P2002 race condition to 409 for username and phone', async () => {
    const prisma = createPrismaMock();
    const current = {
      id: 1,
      username: 'dara',
      displayName: 'Dara',
      role: 'member',
      phone: null,
    };

    // Race on username
    prisma.user.findUnique
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce(null);
    prisma.user.update.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: { target: ['username'] },
      }),
    );

    const service = new UsersService(prisma as unknown as PrismaService);
    await expect(service.updateMe(1, { username: 'raced_name' })).rejects.toThrow(
      new ConflictException('That username is already taken.'),
    );

    // Race on phone
    prisma.user.findUnique
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce(null);
    prisma.user.update.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: { target: ['phone'] },
      }),
    );

    await expect(service.updateMe(1, { phone: '+85512345678' })).rejects.toThrow(
      new ConflictException(
        'This phone number is already connected to another account.',
      ),
    );
  });

  it('returns available=true for current user own username and false for another user', async () => {
    const prisma = createPrismaMock();
    prisma.user.findUnique
      .mockResolvedValueOnce({ id: 1 })
      .mockResolvedValueOnce({ id: 2 });

    const service = new UsersService(prisma as unknown as PrismaService);
    expect(await service.isUsernameAvailable(1, 'dara')).toEqual({
      available: true,
    });
    expect(await service.isUsernameAvailable(1, 'sophea')).toEqual({
      available: false,
    });
  });

  it('verifies currentPassword with argon2 and hashes newPassword on changePassword', async () => {
    const prisma = createPrismaMock();
    const existingHash = await argon2.hash('member123');
    prisma.user.findUnique.mockResolvedValue({
      id: 1,
      passwordHash: existingHash,
    });
    prisma.user.update.mockResolvedValue({});

    const service = new UsersService(prisma as unknown as PrismaService);

    await expect(
      service.changePassword(1, {
        currentPassword: 'wrongpassword',
        newPassword: 'newpassword1',
      }),
    ).rejects.toThrow(new BadRequestException('Current password is incorrect.'));

    await expect(
      service.changePassword(1, {
        currentPassword: 'member123',
        newPassword: 'member123',
      }),
    ).rejects.toThrow(BadRequestException);

    await service.changePassword(1, {
      currentPassword: 'member123',
      newPassword: 'newpassword1',
    });

    const savedHash = prisma.user.update.mock.calls[0]?.[0]?.data?.passwordHash;
    expect(typeof savedHash).toBe('string');
    expect(savedHash).not.toBe('newpassword1');
    expect(await argon2.verify(savedHash, 'newpassword1')).toBe(true);
  });
});
