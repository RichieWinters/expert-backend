import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { UserService } from './user.service';
import { PrismaService } from '../prisma/prisma.service';
import { env } from '../config/env';

describe('UserService.replenish', () => {
  let service: UserService;
  type UpdateManyArgs = {
    where: unknown;
    data: { balance: { increment: number }; lastReplenishAt: Date };
  };

  let updateMany: jest.MockedFunction<
    (args: UpdateManyArgs) => Promise<{ count: number }>
  >;
  let findUnique: jest.MockedFunction<(args: unknown) => Promise<unknown>>;

  const profileRow = {
    id: 1,
    name: 'Player',
    email: 'player@example.com',
    balance: { toNumber: () => 1250 },
    role: 'USER',
    isBanned: false,
    avatarUrl: null,
    onboardingCompleted: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    updateMany =
      jest.fn<(args: UpdateManyArgs) => Promise<{ count: number }>>();
    findUnique = jest.fn<(args: unknown) => Promise<unknown>>();
    service = new UserService({
      user: { updateMany, findUnique },
    } as unknown as PrismaService);
  });

  it('credits the fixed server amount and returns updated profile', async () => {
    updateMany.mockResolvedValue({ count: 1 });
    findUnique.mockResolvedValue(profileRow);

    const result = await service.replenish(1);

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 1 }),
        data: {
          balance: { increment: env.FREE_COIN_AMOUNT },
          lastReplenishAt: expect.any(Date),
        },
      }),
    );
    expect(result.balance).toBe(1250);
    expect(result.amountGranted).toBe(env.FREE_COIN_AMOUNT);
    expect(result.cooldownSeconds).toBe(env.FREE_COIN_COOLDOWN_SECONDS);
    expect(result.nextReplenishAt).toEqual(expect.any(String));
  });

  it('ignores any client-chosen amount (always increments FREE_COIN_AMOUNT)', async () => {
    updateMany.mockResolvedValue({ count: 1 });
    findUnique.mockResolvedValue(profileRow);

    await service.replenish(1);

    const arg = updateMany.mock.calls[0][0];
    expect(arg.data.balance.increment).toBe(env.FREE_COIN_AMOUNT);
    expect(arg.data.balance.increment).not.toBe(999999);
  });

  it('rejects with 429 and retryAfterSeconds when cooldown is active', async () => {
    const lastReplenishAt = new Date(Date.now() - 18_000);
    updateMany.mockResolvedValue({ count: 0 });
    findUnique.mockResolvedValue({ lastReplenishAt });

    let caught: unknown;
    try {
      await service.replenish(1);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(HttpException);
    const exception = caught as HttpException;
    expect(exception.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    const body = exception.getResponse() as {
      message: string;
      retryAfterSeconds: number;
    };
    expect(body.message).toBe('Please wait before claiming again.');
    expect(body.retryAfterSeconds).toBeGreaterThan(0);
    expect(body.retryAfterSeconds).toBeLessThanOrEqual(
      env.FREE_COIN_COOLDOWN_SECONDS,
    );
  });

  it('throws NotFound when user does not exist', async () => {
    updateMany.mockResolvedValue({ count: 0 });
    findUnique.mockResolvedValue(null);

    await expect(service.replenish(999)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('UserService.banUser (B10)', () => {
  let service: UserService;
  let update: jest.MockedFunction<(args: unknown) => Promise<unknown>>;

  beforeEach(() => {
    update = jest.fn<(args: unknown) => Promise<unknown>>();
    service = new UserService({
      user: { update },
    } as unknown as PrismaService);

    update.mockResolvedValue({
      id: 1,
      name: 'Player',
      email: 'player@example.com',
      balance: { toNumber: () => 100 },
      role: 'USER',
      isBanned: true,
      avatarUrl: null,
      onboardingCompleted: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  it('sets isBanned and increments both token versions', async () => {
    await service.banUser(1);

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1 },
        data: {
          isBanned: true,
          tokenVersion: { increment: 1 },
          adminTokenVersion: { increment: 1 },
        },
      }),
    );
  });
});
