import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { Transform } from 'class-transformer';

// The author's userId comes from the verified JWT (@CurrentUser), never the request body.
export class CreateCommentDto {
  @IsInt()
  @Min(1)
  postId: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  parentId?: number | null;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  content: string;
}
