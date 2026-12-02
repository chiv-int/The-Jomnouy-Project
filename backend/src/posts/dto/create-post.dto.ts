import {
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Min,
  IsBoolean,
} from 'class-validator';
import { Transform } from 'class-transformer';

export const CATEGORIES = ['Question', 'Help', 'Rent', 'Sell'] as const;
export type Category = (typeof CATEGORIES)[number];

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

  @IsInt()
  @Min(1)
  userId: number;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  authorName: string;

  @IsOptional()
  @IsBoolean()
  isClosed?: boolean;

  @IsOptional()
  @IsISO8601()
  createdAt?: string;
}
