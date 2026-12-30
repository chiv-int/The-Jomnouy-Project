import { BadRequestException } from '@nestjs/common';
import { mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileTypeFromBuffer } from 'file-type';
import { getUploadDir } from '../setup.js';

const rawMaxMb = Number(process.env.MAX_IMAGE_MB ?? 5);
export const MAX_IMAGE_MB =
  Number.isInteger(rawMaxMb) && rawMaxMb >= 1 && rawMaxMb <= 20 ? rawMaxMb : 5;
export const MAX_IMAGE_BYTES = MAX_IMAGE_MB * 1024 * 1024;

const rawMaxPostImages = Number(process.env.MAX_POST_IMAGES ?? 5);
export const MAX_POST_IMAGES =
  Number.isInteger(rawMaxPostImages) &&
  rawMaxPostImages >= 1 &&
  rawMaxPostImages <= 10
    ? rawMaxPostImages
    : 5;

const rawMaxCommentImages = Number(process.env.MAX_COMMENT_IMAGES ?? 3);
export const MAX_COMMENT_IMAGES =
  Number.isInteger(rawMaxCommentImages) &&
  rawMaxCommentImages >= 1 &&
  rawMaxCommentImages <= 10
    ? rawMaxCommentImages
    : 3;

const ALLOWED_IMAGE_TYPES = new Map<string, string>([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
]);

// Checks the real magic bytes of the file (not its name or Content-Type header).
export async function detectAllowedImageExtension(
  buffer: Buffer,
): Promise<string | null> {
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected) return null;
  return ALLOWED_IMAGE_TYPES.get(detected.mime) ?? null;
}

// Validates every file in an upload batch before writing anything to disk.
// Shared by both PostsService and CommentsService so one bad file rejects the whole batch.
export async function validateImageBatch(
  files: Express.Multer.File[] | undefined,
): Promise<{ files: Express.Multer.File[]; extensions: string[] }> {
  if (!files || files.length === 0) {
    throw new BadRequestException('Image file is required');
  }

  const extensions: string[] = [];
  for (const file of files) {
    if (!file || !file.buffer) {
      throw new BadRequestException('Image file is required');
    }
    const ext = await detectAllowedImageExtension(file.buffer);
    if (!ext) {
      throw new BadRequestException(
        'Only PNG, JPEG, and WebP images are allowed',
      );
    }
    extensions.push(ext);
  }

  return { files, extensions };
}

// Saves an uploaded image under a random UUID filename so the client's filename is never trusted.
export function saveImageFile(buffer: Buffer, ext: string): string {
  const dir = getUploadDir();
  mkdirSync(dir, { recursive: true });
  const filename = `${randomUUID()}${ext}`;
  writeFileSync(join(dir, filename), buffer);
  return `/uploads/${filename}`;
}

export function deleteImageFile(imageUrl: string | null | undefined) {
  if (!imageUrl || !imageUrl.startsWith('/uploads/')) return;
  try {
    unlinkSync(join(getUploadDir(), basename(imageUrl)));
  } catch {
    // Ignore missing files when cleaning up an old image.
  }
}
