import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';
import { AuthService } from '../auth.service';
import { ClientType } from '../enums/client-type.enum';

jest.mock('passport-jwt', () => ({
  Strategy: class MockStrategy {
    constructor(..._args: unknown[]) {
      void _args;
    }
  },
  ExtractJwt: {
    fromAuthHeaderAsBearerToken: () => () => null,
  },
}));

jest.mock('@nestjs/passport', () => ({
  PassportStrategy: (Base: new (...args: unknown[]) => object) =>
    class extends Base {
      constructor(...args: unknown[]) {
        super(...args);
      }
    },
}));

describe('JwtStrategy.validate', () => {
  let strategy: JwtStrategy;
  let validateUser: jest.MockedFunction<(id: number) => Promise<unknown>>;

  const activeUser = {
    id: 1,
    name: 'Player',
    email: 'player@example.com',
    role: 'USER',
    isBanned: false,
    balance: 100,
    tokenVersion: 3,
    adminTokenVersion: 1,
  };

  beforeEach(() => {
    validateUser = jest.fn<(id: number) => Promise<unknown>>();
    strategy = new JwtStrategy({
      validateUser,
    } as unknown as AuthService);
  });

  it('returns user with clientType when token version matches', async () => {
    validateUser.mockResolvedValue(activeUser);

    const result = await strategy.validate({
      sub: 1,
      email: activeUser.email,
      tokenVersion: 3,
      clientType: ClientType.CLIENT,
    });

    expect(result).toEqual(
      expect.objectContaining({
        id: 1,
        clientType: ClientType.CLIENT,
      }),
    );
  });

  it('rejects when user is missing', async () => {
    validateUser.mockResolvedValue(null);

    await expect(
      strategy.validate({
        sub: 99,
        email: 'x@y.com',
        tokenVersion: 0,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects banned users', async () => {
    validateUser.mockResolvedValue({ ...activeUser, isBanned: true });

    await expect(
      strategy.validate({
        sub: 1,
        email: activeUser.email,
        tokenVersion: 3,
      }),
    ).rejects.toMatchObject({
      message: 'Account is banned',
    });
  });

  it('rejects stale client tokenVersion (e.g. after ban/logout)', async () => {
    validateUser.mockResolvedValue(activeUser);

    await expect(
      strategy.validate({
        sub: 1,
        email: activeUser.email,
        tokenVersion: 2,
        clientType: ClientType.CLIENT,
      }),
    ).rejects.toMatchObject({
      message: 'Session expired, please log in again',
    });
  });

  it('checks adminTokenVersion for ADMIN clientType', async () => {
    validateUser.mockResolvedValue({
      ...activeUser,
      role: 'ADMIN',
      adminTokenVersion: 5,
    });

    await expect(
      strategy.validate({
        sub: 1,
        email: activeUser.email,
        tokenVersion: 1,
        clientType: ClientType.ADMIN,
      }),
    ).rejects.toMatchObject({
      message: 'Session expired, please log in again',
    });

    const ok = await strategy.validate({
      sub: 1,
      email: activeUser.email,
      tokenVersion: 5,
      clientType: ClientType.ADMIN,
    });
    expect(ok.clientType).toBe(ClientType.ADMIN);
  });
});
