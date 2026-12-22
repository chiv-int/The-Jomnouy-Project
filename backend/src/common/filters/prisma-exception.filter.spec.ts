import { describe, expect, it, vi } from 'vitest';
import type { ArgumentsHost } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaExceptionFilter } from './prisma-exception.filter.js';

function makeHost() {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

function makePrismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError('Database error detail', {
    code,
    clientVersion: '7.10.1',
  });
}

describe('PrismaExceptionFilter', () => {
  const filter = new PrismaExceptionFilter();

  it('maps P2002 to 409 Conflict with uniform error JSON', () => {
    const { host, status, json } = makeHost();
    filter.catch(makePrismaError('P2002'), host);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      statusCode: 409,
      error: 'Conflict',
      message: 'A record with this value already exists',
    });
  });

  it('maps P2025 to 404 Not Found with uniform error JSON', () => {
    const { host, status, json } = makeHost();
    filter.catch(makePrismaError('P2025'), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      statusCode: 404,
      error: 'Not Found',
      message: 'Record not found',
    });
  });

  it('maps P2003 to 409 Conflict with uniform error JSON', () => {
    const { host, status, json } = makeHost();
    filter.catch(makePrismaError('P2003'), host);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      statusCode: 409,
      error: 'Conflict',
      message: 'Related record constraint failed',
    });
  });

  it('maps any other Prisma error to generic 500 without leaking details', () => {
    const { host, status, json } = makeHost();
    filter.catch(makePrismaError('P2010'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal server error',
    });
  });
});
