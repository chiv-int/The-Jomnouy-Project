import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { REPORT_STATUSES, type ReportStatusType } from './create-report.dto.js';

// Whitelist allowed sort fields so clients can never send arbitrary column names.
export const REPORT_SORT_FIELDS = ['id', 'createdAt', 'status'] as const;
export type ReportSortField = (typeof REPORT_SORT_FIELDS)[number];

export class ListReportsQuery {
  @IsOptional()
  @IsIn(REPORT_STATUSES)
  status?: ReportStatusType;

  @IsOptional()
  @IsIn(REPORT_SORT_FIELDS)
  _sort?: ReportSortField;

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
