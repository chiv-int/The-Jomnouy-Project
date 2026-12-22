import { describe, expect, it } from 'vitest';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.js';

function makeContext(role?: string): ExecutionContext {
  return {
    getHandler: () => () => {},
    getClass: () => class {},
    switchToHttp: () => ({
      getRequest: () => ({ user: role ? { id: 1, username: 'u', role } : undefined }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  it('allows a moderator on a moderator-only route', () => {
    const reflector = { get: () => ['moderator'] } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(makeContext('moderator'))).toBe(true);
  });

  it('throws 403 Forbidden for a member on a moderator-only route', () => {
    const reflector = { get: () => ['moderator'] } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(makeContext('member'))).toThrow(
      ForbiddenException,
    );
  });
});
