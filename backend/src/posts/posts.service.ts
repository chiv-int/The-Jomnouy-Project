import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePostDto } from './dto/create-post.dto.js';
import { UpdatePostDto } from './dto/update-post.dto.js';
import { ListPostsQuery } from './dto/list-posts.query.js';
import { Prisma } from '../generated/prisma/client.js';
import type { AuthUser } from '../auth/auth-user.js';
import {
  MAX_POST_IMAGES,
  deleteImageFile,
  saveImageFile,
  validateImageBatch,
} from './image-storage.js';

const POST_INCLUDE = {
  user: {
    select: {
      id: true,
      username: true,
      displayName: true,
    },
  },
  images: {
    select: {
      id: true,
      url: true,
      position: true,
    },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.PostInclude;

type PostWithRelations = Prisma.PostGetPayload<{ include: typeof POST_INCLUDE }>;

// Maps Prisma's `user` relation to `author` and exposes ordered `images: [{ id, url }]`.
function formatPost({ user, images, ...post }: PostWithRelations) {
  return {
    ...post,
    images: images.map(({ id, url }) => ({ id, url })),
    author: user,
  };
}

@Injectable()
export class PostsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListPostsQuery) {
    const where: Prisma.PostWhereInput = {};

    if (query.category) {
      where.category = query.category;
    }

    if (query.userId) {
      where.userId = query.userId;
    }

    if (query.id && query.id.length > 0) {
      where.id = query.id.length === 1 ? query.id[0] : { in: query.id };
    }

    if (query.q) {
      where.OR = [
        { title: { contains: query.q, mode: 'insensitive' } },
        { content: { contains: query.q, mode: 'insensitive' } },
      ];
    }

    const sortField = query._sort ?? 'id';
    const sortOrder = query._order ?? 'desc';
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    // Run findMany and count in one transaction so items and total match the same snapshot.
    // Adding { id: 'asc' } keeps page order deterministic when two rows tie on the sort field.
    const [posts, total] = await this.prisma.$transaction([
      this.prisma.post.findMany({
        where,
        include: POST_INCLUDE,
        orderBy: [{ [sortField]: sortOrder }, { id: 'asc' }],
        skip,
        take: pageSize,
      }),
      this.prisma.post.count({ where }),
    ]);

    return {
      items: posts.map(formatPost),
      total,
      page,
      pageSize,
    };
  }

  async findOne(id: number) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      include: POST_INCLUDE,
    });
    if (!post) {
      throw new NotFoundException(`Post ${id} not found`);
    }
    return formatPost(post);
  }

  async create(dto: CreatePostDto, userId: number) {
    // userId comes from the verified JWT, never from the client request body.
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const created = await this.prisma.post.create({
      data: {
        userId,
        title: dto.title,
        content: dto.content,
        category: dto.category,
        isClosed: dto.isClosed ?? false,
        ...(dto.createdAt ? { createdAt: new Date(dto.createdAt) } : {}),
      },
      include: POST_INCLUDE,
    });

    return formatPost(created);
  }

  async update(id: number, dto: UpdatePostDto, user: AuthUser) {
    const post = await this.findOne(id);
    // Only the author may edit their own post (not even a moderator).
    if (post.userId !== user.id) {
      throw new ForbiddenException('You can only edit your own posts');
    }

    const updated = await this.prisma.post.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.content !== undefined ? { content: dto.content } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.isClosed !== undefined ? { isClosed: dto.isClosed } : {}),
      },
      include: POST_INCLUDE,
    });

    return formatPost(updated);
  }

  async addImages(
    id: number,
    files: Express.Multer.File[] | undefined,
    user: AuthUser,
  ) {
    // Validate every file's magic bytes before saving any file to disk.
    // One bad file rejects the whole batch and stores nothing.
    const { files: validatedFiles, extensions } =
      await validateImageBatch(files);

    const savedUrls: string[] = [];
    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const post = await tx.post.findUnique({
          where: { id },
          include: POST_INCLUDE,
        });
        if (!post) {
          throw new NotFoundException(`Post ${id} not found`);
        }
        if (post.userId !== user.id) {
          throw new ForbiddenException(
            'You can only upload images to your own posts',
          );
        }

        const existingCount = post.images.length;
        if (existingCount + validatedFiles.length > MAX_POST_IMAGES) {
          throw new BadRequestException(
            `A post can have at most ${MAX_POST_IMAGES} images.`,
          );
        }

        const lastPosition =
          post.images.length > 0
            ? post.images[post.images.length - 1].position
            : -1;

        for (let i = 0; i < validatedFiles.length; i++) {
          const url = saveImageFile(validatedFiles[i].buffer, extensions[i]);
          savedUrls.push(url);
          await tx.postImage.create({
            data: {
              postId: id,
              url,
              position: lastPosition + 1 + i,
            },
          });
        }

        return tx.post.findUniqueOrThrow({
          where: { id },
          include: POST_INCLUDE,
        });
      });

      return formatPost(updated);
    } catch (error) {
      // Remove any newly saved files if the DB transaction failed.
      for (const url of savedUrls) {
        deleteImageFile(url);
      }
      throw error;
    }
  }

  // Deprecated single-image endpoint wrapper; routes through the multi-image logic.
  async setImage(
    id: number,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    return this.addImages(id, file ? [file] : [], user);
  }

  async removeImage(postId: number, imageId: number, user: AuthUser) {
    // Delete the DB row first and only unlink the file after the transaction succeeds.
    const removedUrl = await this.prisma.$transaction(async (tx) => {
      const post = await tx.post.findUnique({
        where: { id: postId },
        include: {
          images: {
            select: { id: true, url: true, position: true },
            orderBy: [{ position: 'asc' }, { id: 'asc' }],
          },
        },
      });
      if (!post) {
        throw new NotFoundException(`Post ${postId} not found`);
      }
      if (post.userId !== user.id) {
        throw new ForbiddenException(
          'You can only remove images from your own posts',
        );
      }

      const target = post.images.find((img) => img.id === imageId);
      if (!target) {
        throw new NotFoundException(`Image ${imageId} not found on post ${postId}`);
      }

      await tx.postImage.delete({ where: { id: imageId } });
      return target.url;
    });

    deleteImageFile(removedUrl);
  }

  async remove(id: number, user: AuthUser) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      include: POST_INCLUDE,
    });
    if (!post) {
      throw new NotFoundException(`Post ${id} not found`);
    }
    // The author or a moderator may delete a post.
    if (post.userId !== user.id && user.role !== 'moderator') {
      throw new ForbiddenException('You can only delete your own posts');
    }

    // Collect every post and comment image URL before deleting the post (cascade deletes rows).
    const postComments = await this.prisma.comment.findMany({
      where: { postId: id },
      select: {
        imageUrl: true,
        images: { select: { url: true } },
      },
    });

    const filesToDelete = new Set<string>();
    for (const img of post.images) {
      filesToDelete.add(img.url);
    }
    for (const comment of postComments) {
      if (comment.imageUrl) filesToDelete.add(comment.imageUrl);
      for (const img of comment.images ?? []) {
        filesToDelete.add(img.url);
      }
    }

    // Delete the DB row first so files are never removed if the DB delete fails.
    await this.prisma.post.delete({ where: { id } });

    for (const url of filesToDelete) {
      deleteImageFile(url);
    }
  }
}
