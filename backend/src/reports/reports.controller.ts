import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReportsService } from './reports.service.js';
import { CreateReportDto } from './dto/create-report.dto.js';
import { UpdateReportDto } from './dto/update-report.dto.js';
import { WarnReportDto } from './dto/warn-report.dto.js';
import { ListReportsQuery } from './dto/list-reports.query.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles, RolesGuard } from '../auth/roles.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/auth-user.js';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  // Only moderators can list, read, update, or delete reports.
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['moderator'])
  findAll(@Query() query: ListReportsQuery) {
    return this.reportsService.findAll(query);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['moderator'])
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.reportsService.findOne(id);
  }

  // Any logged-in user can file a report; reporterId comes from the JWT.
  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() dto: CreateReportDto, @CurrentUser() user: AuthUser) {
    return this.reportsService.create(dto, user.id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['moderator'])
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReportDto,
  ) {
    return this.reportsService.update(id, dto);
  }

  @Post(':id/warn')
  @ApiOperation({
    summary: 'Send a warning to the reported content author and resolve the report (moderators only)',
  })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['moderator'])
  warn(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: WarnReportDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reportsService.warn(id, dto, user.id);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['moderator'])
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.reportsService.remove(id);
  }
}
