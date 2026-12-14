import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '../generated/prisma/client.js';
import type { AuthUser } from './auth-user.js';

// Put @Roles(['moderator']) on a route to say who may call it.
export const Roles = Reflector.createDecorator<Role[]>();

// Authorization guard: "are you allowed?"
// Always use it AFTER JwtAuthGuard: @UseGuards(JwtAuthGuard, RolesGuard).
// Wrong role means 403.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.get(Roles, context.getHandler());
    if (!roles) return true;
    const user = context.switchToHttp().getRequest<{ user: AuthUser }>().user;
    if (!roles.includes(user.role)) {
      throw new ForbiddenException('You are not allowed to do this');
    }
    return true;
  }
}
