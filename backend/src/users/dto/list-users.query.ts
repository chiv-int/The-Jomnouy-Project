import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export const USER_SORT_FIELDS = ['id', 'username', 'displayName'] as const;
export type UserSortField = (typeof USER_SORT_FIELDS)[number];

export class ListUsersQuery {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsIn(USER_SORT_FIELDS)
  _sort?: UserSortField;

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
