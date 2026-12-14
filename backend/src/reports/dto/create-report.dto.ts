import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Min,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

export const REPORT_STATUSES = ['pending', 'resolved', 'dismissed'] as const;
export type ReportStatusType = (typeof REPORT_STATUSES)[number];

export const REPORT_REASONS = ['Spam', 'AI-generated', 'Other'] as const;
export type ReportReasonType = (typeof REPORT_REASONS)[number];

// reporterId comes from the verified JWT (@CurrentUser), and new reports always start as "pending".
export class CreateReportDto {
  @IsIn(REPORT_REASONS)
  reason: ReportReasonType;

  // Required (5 to 300 trimmed characters) only when reason is "Other".
  // Ignored (stored as null by ReportsService) when reason is "Spam" or "AI-generated".
  @ValidateIf((o: CreateReportDto) => o.reason === 'Other')
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(5, 300)
  details?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  postId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  commentId?: number | null;
}
