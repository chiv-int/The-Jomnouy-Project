import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { RolesGuard } from './roles.js';
import { jwtOptions } from './jwt-options.js';

// @Global so every feature module can use JwtAuthGuard and RolesGuard
// without importing AuthModule again.
@Global()
@Module({
  imports: [
    // Rate limit: 5 requests per minute by default (configurable via AUTH_RATE_LIMIT for e2e tests).
    ThrottlerModule.forRootAsync({
      useFactory: () => [
        {
          ttl: 60_000,
          limit: Number(process.env.AUTH_RATE_LIMIT ?? 5) || 5,
        },
      ],
    }),
    JwtModule.registerAsync({
      useFactory: () => jwtOptions(),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, RolesGuard],
  exports: [JwtModule, JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
