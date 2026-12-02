import { IsInt, Min } from 'class-validator';

export class CreatePinDto {
  @IsInt()
  @Min(1)
  userId: number;

  @IsInt()
  @Min(1)
  postId: number;
}
