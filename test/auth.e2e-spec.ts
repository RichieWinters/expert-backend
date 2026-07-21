import { createHash } from 'crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const email = `banned-user-e2e-${Date.now()}@example.com`;
  const code = '1234';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    // Match main.ts bootstrap so the test exercises the same behavior as
    // the deployed app (global filter + validation pipe).
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);

    await prisma.user.create({
      data: { email, isBanned: true },
    });
    await prisma.emailOtp.create({
      data: {
        email,
        codeHash: hashCode(code),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });
  });

  afterAll(async () => {
    await prisma.emailOtp.deleteMany({ where: { email } });
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
  });

  it('POST /auth/otp/verify for a banned user returns a flat, plain-string message', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/otp/verify')
      .send({ email, code, clientType: 'CLIENT' })
      .expect(401);

    const body = res.body as {
      statusCode: number;
      message: unknown;
      path: string;
      timestamp: unknown;
    };

    expect(body).toEqual(
      expect.objectContaining({
        statusCode: 401,
        message: 'Account is banned',
        path: '/auth/otp/verify',
      }),
    );
    expect(typeof body.message).toBe('string');
    expect(typeof body.timestamp).toBe('string');
  });
});
