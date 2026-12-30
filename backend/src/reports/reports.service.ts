import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateReportDto } from './dto/create-report.dto.js';
import { UpdateReportDto } from './dto/update-report.dto.js';
import { ListReportsQuery } from './dto/list-reports.query.js';
import type { WarnReportDto } from './dto/warn-report.dto.js';
import {
  NotificationType,
  Prisma,
  ReportStatus,
} from '../generated/prisma/client.js';
import {
  NOTIFICATION_SELECT,
  formatNotification,
} from '../notifications/notifications.service.js';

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
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    // Run findMany and count in one transaction so items and total match the same snapshot.
    const [items, total] = await this.prisma.$transaction([
      this.prisma.report.findMany({
        where,
        orderBy: [{ [sortField]: sortOrder }, { id: 'asc' }],
        skip,
        take: pageSize,
      }),
      this.prisma.report.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  async findOne(id: number) {
    const report = await this.prisma.report.findUnique({ where: { id } });
    if (!report) {
      throw new NotFoundException(`Report ${id} not found`);
    }
    return report;
  }

  async create(dto: CreateReportDto, reporterId: number) {
    // Business rule: exactly one target (postId or commentId) must be set
    const hasPost = dto.postId !== undefined && dto.postId !== null;
    const hasComment = dto.commentId !== undefined && dto.commentId !== null;

    if ((hasPost && hasComment) || (!hasPost && !hasComment)) {
      throw new BadRequestException(
        'A report must target either a post or a comment, not both or neither',
      );
    }

    // reporterId comes from the verified JWT, never from the client request body.
    const user = await this.prisma.user.findUnique({ where: { id: reporterId } });
    if (!user) {
      throw new NotFoundException(`User ${reporterId} not found`);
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

    // Only store written details when the reporter chose "Other"; otherwise store null.
    const details =
      dto.reason === 'Other' && typeof dto.details === 'string'
        ? dto.details.trim()
        : null;

    return this.prisma.report.create({
      data: {
        reporterId,
        reason: dto.reason,
        details,
        postId: dto.postId ?? null,
        commentId: dto.commentId ?? null,
        status: ReportStatus.pending,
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

  async warn(id: number, dto: WarnReportDto, moderatorId: number) {
    // Run lookup, warning creation, and report resolution in ONE atomic transaction.
    return this.prisma.$transaction(async (tx) => {
      const report = await tx.report.findUnique({ where: { id } });
      if (!report) {
        throw new NotFoundException(`Report ${id} not found`);
      }
      if (report.status !== ReportStatus.pending) {
        throw new ConflictException('Only pending reports can be warned.');
      }

      let authorId: number;
      let targetPostId: number | null = null;
      let targetCommentId: number | null = null;

      if (report.postId !== null) {
        const post = await tx.post.findUnique({
          where: { id: report.postId },
          select: { id: true, userId: true },
        });
        if (!post) {
          throw new NotFoundException(`Post ${report.postId} not found`);
        }
        authorId = post.userId;
        targetPostId = post.id;
      } else if (report.commentId !== null) {
        const comment = await tx.comment.findUnique({
          where: { id: report.commentId },
          select: { id: true, postId: true, userId: true },
        });
        if (!comment) {
          throw new NotFoundException(`Comment ${report.commentId} not found`);
        }
        authorId = comment.userId;
        targetPostId = comment.postId;
        targetCommentId = comment.id;
      } else {
        throw new NotFoundException(`Target for report ${id} not found`);
      }

      if (authorId === moderatorId) {
        throw new BadRequestException('You cannot warn yourself.');
      }

      // actorId is intentionally null so the warning never exposes who reported or moderated.
      const notification = await tx.notification.create({
        data: {
          userId: authorId,
          type: NotificationType.WARNING,
          actorId: null,
          postId: targetPostId,
          commentId: targetCommentId,
          message: dto.message,
        },
        select: NOTIFICATION_SELECT,
      });

      const resolvedReport = await tx.report.update({
        where: { id },
        data: { status: ReportStatus.resolved },
      });

      return {
        report: resolvedReport,
        notification: formatNotification(notification),
      };
    });
  }

  async remove(id: number) {
    await this.findOne(id);
    await this.prisma.report.delete({ where: { id } });
  }
}
