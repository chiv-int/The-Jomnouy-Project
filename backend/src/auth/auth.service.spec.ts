import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import { AuthService } from './auth.service.js';
import { asPrismaService, createPrismaMock } from '../testing/prisma-mock.js';

describe('AuthService', () => {
  let validHash: string;

  beforeAll(async () => {
    // Hash once so the suite stays fast.
    validHash = await argon2.hash('member123');
  });

  function makeService(prisma = createPrismaMock()) {
    const jwt = {
      signAsync: vi.fn().mockResolvedValue('signed.jwt.token'),
    };
    const service = new AuthService(
      asPrismaService(prisma),
      jwt as unknown as JwtService,
    );
    return { service, prisma, jwt };
  }

  it('registers a new member with a hashed password and never returns email or passwordHash', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 4,
      username: 'sokha_12',
      displayName: 'Sokha',
      role: 'member',
    });

    const user = await service.register({
      email: 'Sokha@Example.com',
      username: 'Sokha_12',
      displayName: 'Sokha',
      password: 'password1',
    });

    expect(user).toEqual({
      id: 4,
      username: 'sokha_12',
      displayName: 'Sokha',
      role: 'member',
    });
    expect(user).not.toHaveProperty('email');
    expect(user).not.toHaveProperty('passwordHash');

    const createdData = prisma.user.create.mock.calls[0]?.[0]?.data;
    expect(createdData.email).toBe('sokha@example.com');
    expect(createdData.username).toBe('sokha_12');
    expect(await argon2.verify(createdData.passwordHash, 'password1')).toBe(
      true,
    );
  });

  it('rejects registration when email is already taken', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValueOnce({ id: 1 });

    await expect(
      service.register({
        email: 'dara@example.com',
        username: 'new_user',
        displayName: 'New',
        password: 'password1',
      }),
    ).rejects.toThrow(
      new ConflictException('An account with this email already exists'),
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects registration when username is already taken', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 1 });

    await expect(
      service.register({
        email: 'new@example.com',
        username: 'dara',
        displayName: 'New',
        password: 'password1',
      }),
    ).rejects.toThrow(new ConflictException('This username is already taken'));
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('logs in a valid user and puts sub (user id) in the JWT payload', async () => {
    const { service, prisma, jwt } = makeService();
    prisma.user.findUnique.mockResolvedValue({
      id: 1,
      email: 'dara@example.com',
      username: 'dara',
      displayName: 'Dara',
      role: 'member',
      isBanned: false,
      passwordHash: validHash,
    });

    const result = await service.login({
      email: 'dara@example.com',
      password: 'member123',
    });

    expect(result).toEqual({
      accessToken: 'signed.jwt.token',
      user: { id: 1, username: 'dara', displayName: 'Dara', role: 'member' },
    });
    expect(jwt.signAsync).toHaveBeenCalledWith({
      sub: 1,
      username: 'dara',
      role: 'member',
    });
  });

  it('rejects wrong password or missing email with the same 401 message', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.login({ email: 'nobody@example.com', password: 'wrong' }),
    ).rejects.toThrow(new UnauthorizedException('Invalid email or password'));

    prisma.user.findUnique.mockResolvedValueOnce({
      id: 1,
      email: 'dara@example.com',
      username: 'dara',
      displayName: 'Dara',
      role: 'member',
      isBanned: false,
      passwordHash: validHash,
    });
    await expect(
      service.login({ email: 'dara@example.com', password: 'wrong' }),
    ).rejects.toThrow(new UnauthorizedException('Invalid email or password'));
  });

  it('blocks banned users from logging in with 403', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({
      id: 2,
      email: 'sophea@example.com',
      username: 'sophea',
      displayName: 'Sophea',
      role: 'member',
      isBanned: true,
      passwordHash: validHash,
    });

    await expect(
      service.login({ email: 'sophea@example.com', password: 'member123' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('returns public user on me() and 401 if user no longer exists', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValueOnce({
      id: 1,
      username: 'dara',
      displayName: 'Dara',
      role: 'member',
    });
    expect(await service.me(1)).toEqual({
      id: 1,
      username: 'dara',
      displayName: 'Dara',
      role: 'member',
    });

    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(service.me(999)).rejects.toThrow(UnauthorizedException);
  });
});
