import { IsInt, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';

export class ListCommentsQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  postId?: number;
}
