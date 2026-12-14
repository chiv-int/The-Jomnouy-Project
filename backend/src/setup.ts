import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';

export function configureApp(app: INestApplication) {
  // Set standard HTTP security headers (X-Content-Type-Options, etc.)
  app.use(helmet());

  // Validate request payloads with class-validator
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Return standard JSON error structure for all exceptions
  app.useGlobalFilters(new HttpExceptionFilter());

  // Enable CORS for Vue 3 dev server
  app.enableCors({
    origin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });
}
