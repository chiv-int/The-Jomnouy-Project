import 'dotenv/config';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  PrismaClient,
  Role,
  Category,
  ReportStatus,
} from '../src/generated/prisma/client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Read db.json from the frontend folder (left untouched as the seed source).
const dbJsonPath = resolve(__dirname, '../../jomnouy/db.json');
const dbData = JSON.parse(readFileSync(dbJsonPath, 'utf-8'));

// Sample images committed in prisma/seed-images/ are copied into UPLOAD_DIR when seeding.
const seedImagesDir = resolve(__dirname, 'seed-images');
const uploadDir = resolve(process.cwd(), process.env.UPLOAD_DIR ?? 'uploads');

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  console.log('Seeding database from jomnouy/db.json...');

  // Hash demo passwords before opening the DB transaction.
  const memberHash = await argon2.hash('member123');
  const moderatorHash = await argon2.hash('moderator123');

  await prisma.$transaction(async (tx) => {
    // Keep the reset and all seed writes atomic.
    await tx.$executeRawUnsafe(
      'TRUNCATE TABLE "Notification", "Pin", "Report", "CommentImage", "Comment", "PostImage", "Post", "User" RESTART IDENTITY CASCADE;',
    );

    // 1. Seed Users (username is unique lowercase; passwords are hashed with argon2).
    for (const user of dbData.users) {
      const displayName = String(user.name);
      const username = displayName.toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const isMod = displayName === 'Moderator';

      await tx.user.create({
        data: {
          id: user.id,
          email: `${username}@example.com`,
          username,
          displayName,
          passwordHash: isMod ? moderatorHash : memberHash,
          role: isMod ? Role.moderator : Role.member,
        },
      });
    }
    console.log(`Seeded ${dbData.users.length} users`);

    // 2. Seed Posts (no stored authorName; author comes from the User relation).
    // Copy any bundled sample photo from prisma/seed-images/post-<id>.jpg into UPLOAD_DIR.
    mkdirSync(uploadDir, { recursive: true });
    for (const post of dbData.posts) {
      let imageUrl: string | null = null;
      const srcImg = resolve(seedImagesDir, `post-${post.id}.jpg`);
      if (post.category !== 'Question' && existsSync(srcImg)) {
        const destName = `seed-post-${post.id}.jpg`;
        copyFileSync(srcImg, resolve(uploadDir, destName));
        imageUrl = `/uploads/${destName}`;
      }

      await tx.post.create({
        data: {
          id: post.id,
          userId: post.userId,
          title: post.title,
          content: post.content,
          category: post.category as Category,
          isClosed: Boolean(post.isClosed),
          createdAt: new Date(post.createdAt),
        },
      });

      if (imageUrl) {
        await tx.postImage.create({
          data: {
            postId: post.id,
            url: imageUrl,
            position: 0,
          },
        });
      }
    }
    console.log(`Seeded ${dbData.posts.length} posts`);

    // 3. Seed Comments (top-level comments start with parentId = null).
    for (const comment of dbData.comments) {
      await tx.comment.create({
        data: {
          id: comment.id,
          postId: comment.postId,
          userId: comment.userId,
          parentId: null,
          content: comment.content,
        },
      });
    }
    console.log(`Seeded ${dbData.comments.length} comments`);

    // 4. Seed Reports
    for (const report of dbData.reports) {
      await tx.report.create({
        data: {
          id: report.id,
          reporterId: report.reporterId,
          reason: report.reason,
          postId: report.postId ?? null,
          commentId: report.commentId ?? null,
          status: (report.status ?? 'pending') as ReportStatus,
          createdAt: new Date(report.createdAt),
        },
      });
    }
    console.log(`Seeded ${dbData.reports.length} reports`);

    // 5. Seed Pins
    for (const pin of dbData.pins) {
      await tx.pin.create({
        data: {
          id: pin.id,
          userId: pin.userId,
          postId: pin.postId,
        },
      });
    }
    console.log(`Seeded ${dbData.pins.length} pins`);

    // 6. Reset PostgreSQL ID sequences to the maximum ID in each table
    // so newly inserted rows never collide with seeded IDs.
    const tables = [
      'User',
      'Post',
      'PostImage',
      'Comment',
      'CommentImage',
      'Report',
      'Pin',
      'Notification',
    ];
    for (const table of tables) {
      await tx.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM "${table}";`,
      );
    }
    console.log('Reset all PostgreSQL ID sequences successfully.');
  });
}

try {
  await main();
} catch (error) {
  console.error('Seeding failed:', error);
  process.exit(1);
} finally {
  await prisma.$disconnect();
}
