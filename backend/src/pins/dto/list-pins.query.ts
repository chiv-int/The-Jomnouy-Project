import { IsInt, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';

export class ListPinsQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  userId?: number;
}
