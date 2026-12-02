import {
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform } from 'class-transformer';

export const REPORT_STATUSES = ['pending', 'resolved', 'dismissed'] as const;
export type ReportStatusType = (typeof REPORT_STATUSES)[number];

export class CreateReportDto {
  @IsInt()
  @Min(1)
  reporterId: number;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  @MaxLength(255)
  reason: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  postId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  commentId?: number | null;

  @IsOptional()
  @IsIn(REPORT_STATUSES)
  status?: ReportStatusType;

  @IsOptional()
  @IsISO8601()
  createdAt?: string;
}
