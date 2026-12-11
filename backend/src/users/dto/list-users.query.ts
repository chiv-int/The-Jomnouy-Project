import { IsOptional, IsString } from 'class-validator';

export class ListUsersQuery {
  @IsOptional()
  @IsString()
  q?: string;
}
