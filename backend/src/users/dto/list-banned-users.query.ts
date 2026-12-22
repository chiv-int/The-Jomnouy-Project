import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export const BANNED_USER_SORT_FIELDS = ['id', 'bannedAt', 'username'] as const;
export type BannedUserSortField = (typeof BANNED_USER_SORT_FIELDS)[number];

export class ListBannedUsersQuery {
  @IsOptional()
  @IsIn(BANNED_USER_SORT_FIELDS)
  _sort?: BannedUserSortField;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  _order?: 'asc' | 'desc';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number;
}
