import { IsString, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
import { USERNAME_MESSAGE, USERNAME_REGEX } from '../../auth/auth.constants.js';

export class UsernameAvailableQuery {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(USERNAME_REGEX, { message: USERNAME_MESSAGE })
  username: string;
}
