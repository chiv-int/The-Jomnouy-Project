import { IsIn, IsOptional, IsString } from 'class-validator';
import { REPORT_STATUSES, type ReportStatusType } from './create-report.dto.js';

export class ListReportsQuery {
  @IsOptional()
  @IsIn(REPORT_STATUSES)
  status?: ReportStatusType;

  @IsOptional()
  @IsString()
  _sort?: string;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  _order?: 'asc' | 'desc';
}
