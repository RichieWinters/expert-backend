import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { Prisma } from '../../../generated/prisma/client';

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;
  let json: jest.MockedFunction<(body: unknown) => unknown>;
  let status: jest.MockedFunction<(code: number) => { json: typeof json }>;

  function host(): ArgumentsHost {
    return {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ method: 'GET', url: '/test' }),
      }),
    } as unknown as ArgumentsHost;
  }

  beforeEach(() => {
    filter = new AllExceptionsFilter();
    json = jest.fn<(body: unknown) => unknown>();
    status = jest.fn<(code: number) => { json: typeof json }>();
    status.mockReturnValue({ json });
  });

  it('maps HttpException string body', () => {
    filter.catch(new BadRequestException('nope'), host());

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'nope',
        path: '/test',
      }),
    );
  });

  it('maps 429 to a friendly rate-limit message', () => {
    filter.catch(
      new HttpException(
        'ThrottlerException: Too Many Requests',
        HttpStatus.TOO_MANY_REQUESTS,
      ),
      host(),
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Too many requests. Please try again later',
      }),
    );
  });

  it('flattens HttpException object body and keeps extras', () => {
    filter.catch(
      new HttpException(
        { message: 'Invalid input', field: 'email', statusCode: 400 },
        HttpStatus.BAD_REQUEST,
      ),
      host(),
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Invalid input',
        field: 'email',
      }),
    );
    const body = json.mock.calls[0][0] as Record<string, unknown>;
    expect(body.error).toBeUndefined();
  });

  it('maps Prisma unique violation to 409', () => {
    const err = new Prisma.PrismaClientKnownRequestError('dup', {
      code: 'P2002',
      clientVersion: 'test',
    });

    filter.catch(err, host());

    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Database request could not be processed',
      }),
    );
  });

  it('maps Prisma not found to 404', () => {
    const err = new Prisma.PrismaClientKnownRequestError('missing', {
      code: 'P2025',
      clientVersion: 'test',
    });

    filter.catch(err, host());
    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
  });

  it('maps Prisma validation errors to 400', () => {
    const err = new Prisma.PrismaClientValidationError('bad', {
      clientVersion: 'test',
    });

    filter.catch(err, host());
    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Invalid data provided' }),
    );
  });

  it('maps unknown errors to 500', () => {
    const errorLog = jest
      .spyOn(
        (filter as unknown as { logger: { error: (...a: unknown[]) => void } })
          .logger,
        'error',
      )
      .mockImplementation(() => undefined);

    filter.catch(new Error('boom'), host());

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Internal server error' }),
    );
    errorLog.mockRestore();
  });
});
