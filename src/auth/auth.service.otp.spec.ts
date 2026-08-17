import { createHmac, createHash } from 'crypto';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { ClientType } from './enums/client-type.enum';
import { LanguagePreference } from '../../generated/prisma/client';
import { env } from '../config/env';

describe('AuthService OTP', () => {
  const EMAIL = 'player@example.com';
  const CODE = '4829';
  const MAX_OTP_ATTEMPTS = 5;

  let service: AuthService;
  let emailOtpDeleteMany: jest.MockedFunction<
    (args: unknown) => Promise<{ count: number }>
  >;
  let emailOtpCreate: jest.MockedFunction<(args: unknown) => Promise<unknown>>;
  let emailOtpFindFirst: jest.MockedFunction<
    (args: unknown) => Promise<unknown>
  >;
  let emailOtpUpdate: jest.MockedFunction<(args: unknown) => Promise<unknown>>;
  let emailOtpDelete: jest.MockedFunction<(args: unknown) => Promise<unknown>>;
  let userFindUnique: jest.MockedFunction<(args: unknown) => Promise<unknown>>;
  let userCreate: jest.MockedFunction<(args: unknown) => Promise<unknown>>;
  let userUpdate: jest.MockedFunction<(args: unknown) => Promise<unknown>>;
  let sendLoginCode: jest.MockedFunction<
    (
      email: string,
      code: string,
      language?: LanguagePreference,
    ) => Promise<void>
  >;
  let jwtSign: jest.MockedFunction<(payload: unknown) => string>;

  const existingUser = {
    id: 1,
    name: 'Player',
    email: EMAIL,
    role: 'USER',
    isBanned: false,
    onboardingCompleted: true,
    tokenVersion: 0,
    adminTokenVersion: 0,
    language: LanguagePreference.RU,
  };

  function hmacHash(code: string): string {
    return createHmac('sha256', env.OTP_PEPPER).update(code).digest('hex');
  }

  function plainSha256(code: string): string {
    return createHash('sha256').update(code).digest('hex');
  }

  function activeOtp(overrides: Record<string, unknown> = {}) {
    return {
      id: 10,
      email: EMAIL,
      codeHash: hmacHash(CODE),
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
      createdAt: new Date(),
      ...overrides,
    };
  }

  beforeEach(() => {
    emailOtpDeleteMany =
      jest.fn<(args: unknown) => Promise<{ count: number }>>();
    emailOtpCreate = jest.fn<(args: unknown) => Promise<unknown>>();
    emailOtpFindFirst = jest.fn<(args: unknown) => Promise<unknown>>();
    emailOtpUpdate = jest.fn<(args: unknown) => Promise<unknown>>();
    emailOtpDelete = jest.fn<(args: unknown) => Promise<unknown>>();
    userFindUnique = jest.fn<(args: unknown) => Promise<unknown>>();
    userCreate = jest.fn<(args: unknown) => Promise<unknown>>();
    userUpdate = jest.fn<(args: unknown) => Promise<unknown>>();
    sendLoginCode =
      jest.fn<
        (
          email: string,
          code: string,
          language?: LanguagePreference,
        ) => Promise<void>
      >();
    jwtSign = jest.fn<(payload: unknown) => string>();

    emailOtpDeleteMany.mockResolvedValue({ count: 0 });
    emailOtpCreate.mockResolvedValue({});
    sendLoginCode.mockResolvedValue(undefined);
    jwtSign.mockReturnValue('jwt-token');
    userFindUnique.mockResolvedValue(existingUser);
    userUpdate.mockResolvedValue({
      ...existingUser,
      tokenVersion: 1,
    });

    service = new AuthService(
      {
        emailOtp: {
          deleteMany: emailOtpDeleteMany,
          create: emailOtpCreate,
          findFirst: emailOtpFindFirst,
          update: emailOtpUpdate,
          delete: emailOtpDelete,
        },
        user: {
          findUnique: userFindUnique,
          create: userCreate,
          update: userUpdate,
        },
      } as unknown as PrismaService,
      { sign: jwtSign } as unknown as JwtService,
      { sendLoginCode } as unknown as EmailService,
    );
  });

  describe('requestOtp', () => {
    it('stores an HMAC-SHA256(code, OTP_PEPPER) hash, not bare sha256', async () => {
      await service.requestOtp({ email: EMAIL });

      expect(emailOtpCreate).toHaveBeenCalledTimes(1);
      const createArg = emailOtpCreate.mock.calls[0][0] as {
        data: { email: string; codeHash: string; expiresAt: Date };
      };
      const sentCode = sendLoginCode.mock.calls[0][1];

      expect(createArg.data.email).toBe(EMAIL);
      expect(createArg.data.codeHash).toBe(hmacHash(sentCode));
      expect(createArg.data.codeHash).not.toBe(plainSha256(sentCode));
    });

    it('keeps a 4-digit numeric code (1000–9999)', async () => {
      await service.requestOtp({ email: EMAIL });

      const sentCode = sendLoginCode.mock.calls[0][1];
      expect(sentCode).toMatch(/^\d{4}$/);
      const n = Number(sentCode);
      expect(n).toBeGreaterThanOrEqual(1000);
      expect(n).toBeLessThanOrEqual(9999);
    });

    it.each([
      LanguagePreference.EN,
      LanguagePreference.RU,
      LanguagePreference.AR,
    ])('sends the OTP email with request language %s', async (language) => {
      await service.requestOtp({ email: EMAIL, language });

      expect(sendLoginCode).toHaveBeenCalledWith(
        EMAIL,
        expect.stringMatching(/^\d{4}$/),
        language,
      );
      expect(userFindUnique).not.toHaveBeenCalled();
    });

    it('falls back to the account language when request language is omitted', async () => {
      await service.requestOtp({ email: EMAIL });

      expect(userFindUnique).toHaveBeenCalledWith({
        where: { email: EMAIL },
        select: { language: true },
      });
      expect(sendLoginCode).toHaveBeenCalledWith(
        EMAIL,
        expect.stringMatching(/^\d{4}$/),
        LanguagePreference.RU,
      );
    });

    it('defaults to EN when language is omitted and the user is unknown', async () => {
      userFindUnique.mockResolvedValue(null);

      await service.requestOtp({ email: EMAIL });

      expect(sendLoginCode).toHaveBeenCalledWith(
        EMAIL,
        expect.stringMatching(/^\d{4}$/),
        LanguagePreference.EN,
      );
    });
  });

  describe('attempt lockout', () => {
    it('increments attempts on wrong code and does not issue a token', async () => {
      emailOtpFindFirst.mockResolvedValue(activeOtp({ attempts: 1 }));
      emailOtpUpdate.mockResolvedValue(activeOtp({ attempts: 2 }));
      emailOtpDeleteMany.mockResolvedValue({ count: 0 });

      await expect(
        service.verifyOtp({
          email: EMAIL,
          code: '0000',
          clientType: ClientType.CLIENT,
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(emailOtpUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 10 },
          data: { attempts: { increment: 1 } },
        }),
      );
      expect(jwtSign).not.toHaveBeenCalled();
    });

    it(`invalidates the challenge after ${MAX_OTP_ATTEMPTS} failed attempts`, async () => {
      emailOtpFindFirst.mockResolvedValue(
        activeOtp({ attempts: MAX_OTP_ATTEMPTS - 1 }),
      );
      emailOtpDeleteMany.mockResolvedValue({ count: 0 });
      emailOtpDelete.mockResolvedValue({});

      await expect(
        service.verifyOtp({
          email: EMAIL,
          code: '0000',
          clientType: ClientType.CLIENT,
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(emailOtpDelete).toHaveBeenCalledWith({ where: { id: 10 } });
      expect(jwtSign).not.toHaveBeenCalled();
    });
  });

  describe('atomic consume', () => {
    it('consumes OTP with a conditional delete (hash + not expired + under attempt cap)', async () => {
      emailOtpDeleteMany.mockResolvedValue({ count: 1 });

      const result = await service.verifyOtp({
        email: EMAIL,
        code: CODE,
        clientType: ClientType.CLIENT,
      });

      expect(emailOtpDeleteMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            email: EMAIL,
            codeHash: hmacHash(CODE),
            expiresAt: expect.objectContaining({ gt: expect.any(Date) }),
            attempts: expect.objectContaining({ lt: MAX_OTP_ATTEMPTS }),
          }),
        }),
      );
      expect(result.token).toBe('jwt-token');
      expect(jwtSign).toHaveBeenCalled();
    });

    it('rejects when conditional consume deletes 0 rows (parallel verify / already used)', async () => {
      emailOtpDeleteMany.mockResolvedValue({ count: 0 });
      emailOtpFindFirst.mockResolvedValue(null);

      await expect(
        service.verifyOtp({
          email: EMAIL,
          code: CODE,
          clientType: ClientType.CLIENT,
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(jwtSign).not.toHaveBeenCalled();
      expect(userUpdate).not.toHaveBeenCalled();
    });
  });
});
