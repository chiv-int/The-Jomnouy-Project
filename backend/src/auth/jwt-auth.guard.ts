import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser, JwtPayload } from './auth-user.js';

// Authentication guard: "who are you?"
// Reads "Authorization: Bearer <token>", checks the signature and the expiry,
// verifies the account still exists and is not banned, and puts the user on the request.
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) {
      throw new UnauthorizedException('Please log in');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException(
        'Your session has expired, please log in again',
      );
    }

    // Re-check ban status so a banned user's existing token stops working immediately.
    const dbUser = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, username: true, role: true, isBanned: true },
    });
    if (!dbUser) {
      throw new UnauthorizedException('Please log in');
    }
    if (dbUser.isBanned) {
      throw new ForbiddenException('Your account has been banned.');
    }

    request.user = {
      id: dbUser.id,
      username: dbUser.username,
      role: dbUser.role,
    };
    return true;
  }
}
