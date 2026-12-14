import {
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  IsBoolean,
} from 'class-validator';
import { Transform } from 'class-transformer';

export const CATEGORIES = ['Question', 'Help', 'Rent', 'Sell'] as const;
export type Category = (typeof CATEGORIES)[number];

// The author's userId comes from the verified JWT (@CurrentUser), never the request body.
export class CreatePostDto {
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 100)
  title: string;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  content: string;

  @IsIn(CATEGORIES)
  category: Category;

  @IsOptional()
  @IsBoolean()
  isClosed?: boolean;

  @IsOptional()
  @IsISO8601()
  createdAt?: string;
}
