import { Prisma } from '../generated/prisma/client.js';
import type { AuthUser } from '../auth/auth-user.js';

export const DARA: AuthUser = { id: 1, username: 'dara', role: 'member' };
export const SOPHEA: AuthUser = { id: 2, username: 'sophea', role: 'member' };
export const MOD: AuthUser = { id: 3, username: 'moderator', role: 'moderator' };

export function makePost(overrides: Record<string, unknown> = {}) {
  return {
    id: 10,
    userId: DARA.id,
    title: 'Desk lamp',
    content: 'Warm light, works great.',
    category: 'Sell',
    images: [],
    isClosed: false,
    createdAt: new Date('2026-12-01T08:00:00Z'),
    user: { id: DARA.id, username: DARA.username, displayName: 'Dara' },
    ...overrides,
  };
}

export function makeComment(overrides: Record<string, unknown> = {}) {
  return {
    id: 5,
    postId: 3,
    userId: DARA.id,
    parentId: null,
    content: 'Hello world',
    imageUrl: null,
    images: [],
    user: { id: DARA.id, username: DARA.username, displayName: 'Dara' },
    ...overrides,
  };
}

export function makeReport(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    reporterId: DARA.id,
    reason: 'Spam',
    details: null,
    postId: 2,
    commentId: null,
    status: 'pending',
    createdAt: new Date('2026-12-01T09:00:00Z'),
    ...overrides,
  };
}

export function makePin(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    userId: DARA.id,
    postId: 3,
    ...overrides,
  };
}

export function makeNotification(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    type: 'COMMENT_ON_POST' as const,
    message: null,
    readAt: null,
    createdAt: new Date('2026-12-28T08:00:00Z'),
    actor: { id: SOPHEA.id, username: SOPHEA.username, displayName: 'Sophea' },
    post: { id: 10, title: 'Desk lamp' },
    comment: { id: 5, content: 'Hello world' },
    ...overrides,
  };
}

export function makeP2002Error(target: string[]) {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '7.10.1',
    meta: { target },
  });
}
