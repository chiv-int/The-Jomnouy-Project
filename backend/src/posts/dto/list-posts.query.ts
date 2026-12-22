import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { CATEGORIES, type Category } from './create-post.dto.js';

// Whitelist allowed sort fields so clients can never send arbitrary column names.
export const POST_SORT_FIELDS = ['id', 'createdAt', 'title'] as const;
export type PostSortField = (typeof POST_SORT_FIELDS)[number];

export class ListPostsQuery {
  @IsOptional()
  @IsIn(CATEGORIES)
  category?: Category;

  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId?: number;

  @IsOptional()
  @Transform(({ value }) => {
    if (Array.isArray(value)) {
      return value.map((v) => Number(v));
    }
    if (typeof value === 'string') {
      if (value.includes(',')) {
        return value.split(',').map((v) => Number(v.trim()));
      }
      return [Number(value)];
    }
    return [Number(value)];
  })
  id?: number[];

  @IsOptional()
  @IsIn(POST_SORT_FIELDS)
  _sort?: PostSortField;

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
