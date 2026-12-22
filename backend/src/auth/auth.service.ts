import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Role } from '../generated/prisma/client.js';
import type { JwtPayload } from './auth-user.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

// What the API may send back about a user. Never the email or the password hash.
export interface PublicUser {
  id: number;
  username: string;
  displayName: string;
  role: Role;
}

const PUBLIC_USER_SELECT = {
  id: true,
  username: true,
  displayName: true,
  role: true,
} as const;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  // Sign up. New accounts are always "member": the client cannot choose a role.
  async register(dto: RegisterDto): Promise<PublicUser> {
    const email = dto.email.toLowerCase();
    const username = dto.username.toLowerCase();

    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('An account with this email already exists');
    }
    if (await this.prisma.user.findUnique({ where: { username } })) {
      throw new ConflictException('This username is already taken');
    }

    // The password is hashed with argon2 before it is saved.
    return this.prisma.user.create({
      data: {
        email,
        username,
        displayName: dto.displayName,
        passwordHash: await argon2.hash(dto.password),
      },
      select: PUBLIC_USER_SELECT,
    });
  }

  async login(
    dto: LoginDto,
  ): Promise<{ accessToken: string; user: PublicUser }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    // Same message for "no such email" and "wrong password", so nobody can
    // use the error to find out which emails have an account.
    if (!user || !(await this.passwordMatches(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.isBanned) {
      throw new ForbiddenException('Your account has been banned.');
    }

    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
    };
    return {
      accessToken: await this.jwt.signAsync(payload),
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
      },
    };
  }

  // Who am I? Used by the frontend to restore the session after a page reload.
  async me(id: number): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: PUBLIC_USER_SELECT,
    });
    if (!user) throw new UnauthorizedException('Please log in');
    return user;
  }

  // argon2.verify throws if the stored hash is not a real hash (for example a
  // placeholder), so treat that as "wrong password" instead of a server error.
  private async passwordMatches(hash: string, password: string) {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }
}
