import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';

// Maps common Prisma database errors into the same { statusCode, error, message } JSON shape.
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal Server Error';
    let message = 'Internal server error';

    switch (exception.code) {
      case 'P2002': {
        statusCode = HttpStatus.CONFLICT;
        error = 'Conflict';
        message = 'A record with this value already exists';
        break;
      }
      case 'P2025': {
        statusCode = HttpStatus.NOT_FOUND;
        error = 'Not Found';
        message = 'Record not found';
        break;
      }
      case 'P2003': {
        statusCode = HttpStatus.CONFLICT;
        error = 'Conflict';
        message = 'Related record constraint failed';
        break;
      }
    }

    response.status(statusCode).json({ statusCode, error, message });
  }
}
