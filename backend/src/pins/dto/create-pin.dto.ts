import { IsInt, Min } from 'class-validator';

// The user's id comes from the verified JWT (@CurrentUser), never the request body.
export class CreatePinDto {
  @IsInt()
  @Min(1)
  postId: number;
}
