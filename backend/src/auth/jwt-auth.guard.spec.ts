import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { asPrismaService, createPrismaMock } from '../testing/prisma-mock.js';
import { DARA } from '../testing/fixtures.js';

function makeContext(authorization?: string) {
  const request: { headers: { authorization?: string }; user?: unknown } = {
    headers: authorization ? { authorization } : {},
  };
  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
  return { context, request };
}

describe('JwtAuthGuard', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let jwt: { verifyAsync: ReturnType<typeof vi.fn> };
  let guard: JwtAuthGuard;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    jwt = { verifyAsync: vi.fn() };
    guard = new JwtAuthGuard(
      jwt as unknown as JwtService,
      asPrismaService(prisma),
    );
  });

  it('rejects requests with no Bearer token (401)', async () => {
    const { context } = makeContext();
    await expect(guard.canActivate(context)).rejects.toThrow(
      new UnauthorizedException('Please log in'),
    );
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
  });

  it('rejects invalid or expired tokens (401)', async () => {
    jwt.verifyAsync.mockRejectedValue(new Error('invalid signature'));
    const { context } = makeContext('Bearer bad.token.here');
    await expect(guard.canActivate(context)).rejects.toThrow(
      new UnauthorizedException('Your session has expired, please log in again'),
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects tokens whose user no longer exists (401)', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 99, username: 'ghost', role: 'member' });
    prisma.user.findUnique.mockResolvedValue(null);
    const { context } = makeContext('Bearer valid.token');
    await expect(guard.canActivate(context)).rejects.toThrow(
      new UnauthorizedException('Please log in'),
    );
  });

  it('rejects tokens for banned users immediately (403)', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: DARA.id, username: 'dara', role: 'member' });
    prisma.user.findUnique.mockResolvedValue({
      id: DARA.id,
      username: 'dara',
      role: 'member',
      isBanned: true,
    });
    const { context, request } = makeContext('Bearer valid.token');
    await expect(guard.canActivate(context)).rejects.toThrow(
      new ForbiddenException('Your account has been banned.'),
    );
    expect(request.user).toBeUndefined();
  });

  it('attaches the active DB user to request.user and returns true', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: DARA.id, username: 'dara', role: 'member' });
    prisma.user.findUnique.mockResolvedValue({
      id: DARA.id,
      username: 'dara',
      role: 'member',
      isBanned: false,
    });
    const { context, request } = makeContext('Bearer valid.token');
    expect(await guard.canActivate(context)).toBe(true);
    expect(request.user).toEqual(DARA);
  });
});
