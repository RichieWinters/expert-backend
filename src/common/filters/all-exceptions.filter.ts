import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Prisma } from '../../../generated/prisma/client';

const PRISMA_STATUS_BY_CODE: Record<string, number> = {
  P2002: HttpStatus.CONFLICT, // Unique constraint violation
  P2003: HttpStatus.BAD_REQUEST, // Foreign key constraint violation
  P2025: HttpStatus.NOT_FOUND, // Record not found
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { status, message, extras } = this.resolve(exception);

    if (status >= Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
      this.logger.error(
        `${request.method} ${request.url} -> ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      statusCode: status,
      message,
      ...extras,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }

  private resolve(exception: unknown): {
    status: number;
    message: unknown;
    extras?: Record<string, unknown>;
  } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === Number(HttpStatus.TOO_MANY_REQUESTS)) {
        return {
          status,
          message: 'Too many requests. Please try again later',
        };
      }
      const body = exception.getResponse();
      if (typeof body === 'string') {
        return { status, message: body };
      }
      if (this.hasMessage(body)) {
        const { message, ...rest } = body as {
          message: unknown;
        } & Record<string, unknown>;
        delete rest.statusCode;
        delete rest.error;
        return {
          status,
          message,
          extras: Object.keys(rest).length > 0 ? rest : undefined,
        };
      }
      return { status, message: body };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      const status =
        PRISMA_STATUS_BY_CODE[exception.code] ?? HttpStatus.BAD_REQUEST;
      return { status, message: 'Database request could not be processed' };
    }

    if (exception instanceof Prisma.PrismaClientValidationError) {
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Invalid data provided',
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
    };
  }

  private hasMessage(body: unknown): body is { message: unknown } {
    return typeof body === 'object' && body !== null && 'message' in body;
  }
}
