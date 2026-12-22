import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';

// Formats every HTTP error into the uniform shape defined in jomnouy/docs/api-contract.md
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal Server Error';
    let message: string | string[] = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
        error = this.statusToError(status);
      } else if (typeof res === 'object' && res !== null) {
        const r = res as Record<string, any>;
        message = r.message ?? exception.message;
        error = r.error ?? this.statusToError(status);
      }
    }
    // Unexpected errors keep the generic "Internal server error" message so
    // database details and stack traces are never leaked to the client.

    response.status(status).json({
      statusCode: status,
      error,
      message,
    });
  }

  private statusToError(status: number): string {
    switch (status) {
      case 400:
        return 'Bad Request';
      case 401:
        return 'Unauthorized';
      case 403:
        return 'Forbidden';
      case 404:
        return 'Not Found';
      case 409:
        return 'Conflict';
      case 413:
        return 'Payload Too Large';
      case 429:
        return 'Too Many Requests';
      default:
        return 'Error';
    }
  }
}
