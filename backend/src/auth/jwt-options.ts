import type { JwtModuleOptions } from '@nestjs/jwt';

// The secret comes from .env, never from the code. A short secret is easy to guess,
// so the app refuses to start without one that is at least 32 characters long.
export function jwtOptions(
  env: NodeJS.ProcessEnv = process.env,
): JwtModuleOptions {
  const secret = env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be set and at least 32 characters long');
  }
  // Tokens stop working after 1 hour.
  return { secret, signOptions: { expiresIn: '1h' } };
}
