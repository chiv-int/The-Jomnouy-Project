import type { Role } from '../generated/prisma/client.js';

// The logged-in user, built from the JWT and attached to the request by JwtAuthGuard.
export interface AuthUser {
  id: number;
  username: string;
  role: Role;
}

// What we put inside the token. "sub" (subject) is the user id.
export interface JwtPayload {
  sub: number;
  username: string;
  role: Role;
}
