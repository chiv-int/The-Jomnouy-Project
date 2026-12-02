import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateReportDto } from './dto/create-report.dto.js';
import { UpdateReportDto } from './dto/update-report.dto.js';
import { ListReportsQuery } from './dto/list-reports.query.js';
import { Prisma, ReportStatus } from '../generated/prisma/client.js';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListReportsQuery) {
    const where: Prisma.ReportWhereInput = {};

    if (query.status) {
      where.status = query.status as ReportStatus;
    }

    const sortField = query._sort ?? 'id';
    const sortOrder = query._order ?? 'desc';

    return this.prisma.report.findMany({
      where,
      orderBy: { [sortField]: sortOrder },
    });
  }

  async findOne(id: number) {
    const report = await this.prisma.report.findUnique({ where: { id } });
    if (!report) {
      throw new NotFoundException(`Report ${id} not found`);
    }
    return report;
  }

  async create(dto: CreateReportDto) {
    // Business rule: exactly one target (postId or commentId) must be set
    const hasPost = dto.postId !== undefined && dto.postId !== null;
    const hasComment = dto.commentId !== undefined && dto.commentId !== null;

    if ((hasPost && hasComment) || (!hasPost && !hasComment)) {
      throw new BadRequestException(
        'A report must target either a post or a comment, not both or neither',
      );
    }

    // Verify reporter user exists
    const user = await this.prisma.user.findUnique({ where: { id: dto.reporterId } });
    if (!user) {
      throw new NotFoundException(`User ${dto.reporterId} not found`);
    }

    // Verify target post or comment exists
    if (hasPost) {
      const post = await this.prisma.post.findUnique({ where: { id: dto.postId! } });
      if (!post) {
        throw new NotFoundException(`Post ${dto.postId} not found`);
      }
    }

    if (hasComment) {
      const comment = await this.prisma.comment.findUnique({
        where: { id: dto.commentId! },
      });
      if (!comment) {
        throw new NotFoundException(`Comment ${dto.commentId} not found`);
      }
    }

    return this.prisma.report.create({
      data: {
        reporterId: dto.reporterId,
        reason: dto.reason,
        postId: dto.postId ?? null,
        commentId: dto.commentId ?? null,
        status: (dto.status ?? 'pending') as ReportStatus,
        ...(dto.createdAt ? { createdAt: new Date(dto.createdAt) } : {}),
      },
    });
  }

  async update(id: number, dto: UpdateReportDto) {
    await this.findOne(id);

    return this.prisma.report.update({
      where: { id },
      data: {
        status: dto.status as ReportStatus,
      },
    });
  }

  async remove(id: number) {
    await this.findOne(id);
    await this.prisma.report.delete({ where: { id } });
  }
}
