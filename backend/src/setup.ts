import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import express from 'express';
import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter.js';
import { requestLogger } from './common/request-logger.js';

export function getUploadDir(): string {
  return resolve(process.cwd(), process.env.UPLOAD_DIR ?? 'uploads');
}

export function configureApp(app: NestExpressApplication) {
  // Trust the first proxy hop (Nginx) ONLY when TRUST_PROXY=true in the environment,
  // so rate limiting sees the real client IP instead of 127.0.0.1. OFF by default.
  const trustProxy = process.env.TRUST_PROXY?.trim().toLowerCase();
  if (trustProxy === 'true' || trustProxy === '1') {
    app.set('trust proxy', 1);
  }

  // Explicit JSON & form body size cap (rejects larger payloads with 413 Payload Too Large).
  app.useBodyParser('json', { limit: '100kb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '100kb' });

  // Set standard HTTP security headers. Allow cross-origin image display from the Vue app.
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  // Concise request logging (never logs bodies or Authorization headers).
  if (process.env.NODE_ENV !== 'test') {
    app.use(requestLogger);
  }

  // Serve uploaded post images from /uploads/<uuid>.<ext>.
  const uploadDir = getUploadDir();
  mkdirSync(uploadDir, { recursive: true });
  app.use('/uploads', express.static(uploadDir));

  // Validate request payloads with class-validator
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Return standard JSON error structure for all exceptions.
  // PrismaExceptionFilter is registered last so it handles Prisma errors before the catch-all filter.
  app.useGlobalFilters(new HttpExceptionFilter(), new PrismaExceptionFilter());

  // Enable CORS for Vue 3 dev server (and Playwright web server if configured)
  app.enableCors({
    origin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Publish interactive OpenAPI / Swagger documentation at /docs unless SWAGGER_ENABLED=false.
  // Never gated on NODE_ENV so deployment decides explicitly.
  const rawSwagger = process.env.SWAGGER_ENABLED?.trim().toLowerCase();
  if (rawSwagger !== 'false' && rawSwagger !== '0') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Jomnouy API')
      .setDescription(
        'REST API for the Jomnouy community board (posts, comments, pins, reports, and accounts).',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document);
  }
}
