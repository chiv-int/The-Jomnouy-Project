import { IsIn } from 'class-validator';
import { REPORT_STATUSES, type ReportStatusType } from './create-report.dto.js';

export class UpdateReportDto {
  @IsIn(REPORT_STATUSES)
  status: ReportStatusType;
}
