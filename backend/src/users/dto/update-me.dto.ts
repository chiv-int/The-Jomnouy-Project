import {
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  PHONE_MESSAGE,
  PHONE_REGEX,
  USERNAME_MESSAGE,
  USERNAME_REGEX,
} from '../../auth/auth.constants.js';

export class UpdateMeDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 30)
  displayName?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(USERNAME_REGEX, { message: USERNAME_MESSAGE })
  username?: string;

  // Empty string or null clears the phone number; otherwise strip spaces/dashes and validate.
  @IsOptional()
  @Transform(({ value }) => {
    if (value === null) return null;
    if (typeof value === 'string') {
      const cleaned = value.replace(/[\s-]+/g, '');
      return cleaned === '' ? null : cleaned;
    }
    return value;
  })
  @ValidateIf((_o: UpdateMeDto, v: unknown) => v !== null && v !== undefined)
  @IsString()
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  phone?: string | null;
}
