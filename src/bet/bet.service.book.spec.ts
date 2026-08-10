import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { BetService } from './bet.service';
import { PrismaService } from '../prisma/prisma.service';
import { PandaScoreService } from '../panda-score/panda-score.service';
import { PandaRawMatch } from '../panda-score/panda-score.types';

describe('BetService.book', () => {
  const MATCH_ID = 1246497;
  const TEAM_A_ID = 1001;
  const TEAM_B_ID = 1002;
  const USER_ID = 7;

  type DecimalLike = {
    equals: (n: number) => boolean;
    toNumber: () => number;
    times?: (m: number) => DecimalLike;
  };

  function decimal(value: number): DecimalLike {
    return {
      equals: (n) => value === n,
      toNumber: () => value,
      times: (m) => decimal(value * m),
    };
  }

  function rawMatch(overrides: Partial<PandaRawMatch> = {}): PandaRawMatch {
    return {
      id: MATCH_ID,
      status: 'not_started',
      scheduled_at: '2026-08-01T12:00:00Z',
      opponents: [
        {
          type: 'Team',
          opponent: { id: TEAM_A_ID, name: 'Alpha', image_url: null },
        },
        {
          type: 'Team',
          opponent: { id: TEAM_B_ID, name: 'Beta', image_url: null },
        },
      ],
      videogame: { name: 'Counter-Strike', slug: 'cs-go' },
      league: { name: 'Test League' },
      ...overrides,
    };
  }

  function createdBet(overrides: Record<string, unknown> = {}) {
    return {
      id: 99,
      userId: USER_ID,
      pandaMatchId: MATCH_ID,
      amount: decimal(20),
      team: 'Alpha',
      teamId: TEAM_A_ID,
      result: 'ACTIVE',
      payout: decimal(0),
      multiplier: decimal(1.9),
      idempotencyKey: null,
      teamA: 'Alpha',
      teamB: 'Beta',
      teamAId: TEAM_A_ID,
      teamBId: TEAM_B_ID,
      teamAImage: null,
      teamBImage: null,
      videogameName: 'Counter-Strike',
      leagueName: 'Test League',
      scheduledAt: new Date('2026-08-01T12:00:00Z'),
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides,
    };
  }

  let service: BetService;
  let getMatch: jest.MockedFunction<(id: number) => Promise<PandaRawMatch>>;
  let findFirst: jest.MockedFunction<(args: unknown) => Promise<unknown>>;
  let transaction: jest.MockedFunction<
    (fn: (tx: unknown) => Promise<unknown>) => Promise<unknown>
  >;
  let userUpdate: jest.MockedFunction<(args: unknown) => Promise<unknown>>;
  let userFindUnique: jest.MockedFunction<(args: unknown) => Promise<unknown>>;
  let betCreate: jest.MockedFunction<(args: unknown) => Promise<unknown>>;

  beforeEach(() => {
    getMatch = jest.fn<(id: number) => Promise<PandaRawMatch>>();
    findFirst = jest.fn<(args: unknown) => Promise<unknown>>();
    userUpdate = jest.fn<(args: unknown) => Promise<unknown>>();
    userFindUnique = jest.fn<(args: unknown) => Promise<unknown>>();
    betCreate = jest.fn<(args: unknown) => Promise<unknown>>();
    transaction = jest.fn(async (fn) => {
      const tx = {
        user: { update: userUpdate, findUnique: userFindUnique },
        bet: { create: betCreate },
      };
      return fn(tx);
    });

    getMatch.mockResolvedValue(rawMatch());
    findFirst.mockResolvedValue(null);
    userUpdate.mockResolvedValue({ id: USER_ID });
    betCreate.mockResolvedValue(createdBet());

    service = new BetService(
      {
        bet: { findFirst },
        $transaction: transaction,
      } as unknown as PrismaService,
      { getMatch } as unknown as PandaScoreService,
    );
  });

  it('books a bet after live match check: debits balance and stores team IDs', async () => {
    const result = await service.book(USER_ID, {
      pandaMatchId: MATCH_ID,
      amount: 20,
      team: 'Alpha',
    });

    expect(getMatch).toHaveBeenCalledWith(MATCH_ID);
    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: USER_ID, balance: { gte: 20 } },
        data: { balance: { decrement: 20 } },
      }),
    );
    expect(betCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: USER_ID,
          team: 'Alpha',
          teamId: TEAM_A_ID,
          teamAId: TEAM_A_ID,
          teamBId: TEAM_B_ID,
          amount: 20,
        }),
      }),
    );
    expect(result.status).toBe('ACTIVE');
    expect(result.amount).toBe(20);
    expect(result.pickedTeam).toBe('Alpha');
  });

  it('rejects when match is not bettable', async () => {
    getMatch.mockResolvedValue(rawMatch({ status: 'finished' }));

    await expect(
      service.book(USER_ID, {
        pandaMatchId: MATCH_ID,
        amount: 20,
        team: 'Alpha',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects unknown team name', async () => {
    await expect(
      service.book(USER_ID, {
        pandaMatchId: MATCH_ID,
        amount: 20,
        team: 'Gamma',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects insufficient balance', async () => {
    userUpdate.mockRejectedValue(new Error('record not found'));
    userFindUnique.mockResolvedValue({ id: USER_ID });

    await expect(
      service.book(USER_ID, {
        pandaMatchId: MATCH_ID,
        amount: 20,
        team: 'Alpha',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(betCreate).not.toHaveBeenCalled();
  });

  it('returns existing bet when idempotency key matches same payload', async () => {
    const existing = createdBet({
      idempotencyKey: 'idem-1',
      amount: decimal(20),
    });
    findFirst.mockResolvedValue(existing);

    const result = await service.book(USER_ID, {
      pandaMatchId: MATCH_ID,
      amount: 20,
      team: 'Alpha',
      idempotencyKey: 'idem-1',
    });

    expect(getMatch).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
    expect(result.id).toBe(99);
  });

  it('conflicts when idempotency key is reused with a different payload', async () => {
    findFirst.mockResolvedValue(
      createdBet({
        idempotencyKey: 'idem-1',
        team: 'Beta',
        teamId: TEAM_B_ID,
        amount: decimal(20),
      }),
    );

    await expect(
      service.book(USER_ID, {
        pandaMatchId: MATCH_ID,
        amount: 20,
        team: 'Alpha',
        idempotencyKey: 'idem-1',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects when match is missing / unsupported', async () => {
    getMatch.mockResolvedValue(
      rawMatch({
        opponents: [
          { type: 'Team', opponent: { id: TEAM_A_ID, name: 'Alpha' } },
          {
            type: 'Team',
            opponent: { name: 'Beta' } as { id: number; name: string },
          },
        ],
      }),
    );

    await expect(
      service.book(USER_ID, {
        pandaMatchId: MATCH_ID,
        amount: 20,
        team: 'Alpha',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('BetService.drawPandaMatch / refundPandaMatch', () => {
  const MATCH_ID = 55;

  type DecimalLike = { toNumber: () => number };

  function decimal(value: number): DecimalLike {
    return { toNumber: () => value };
  }

  let service: BetService;
  let findMany: jest.MockedFunction<() => Promise<unknown[]>>;
  let updateMany: jest.MockedFunction<
    (args: unknown) => Promise<{ count: number }>
  >;
  let userUpdate: jest.MockedFunction<(args: unknown) => Promise<unknown>>;
  let transaction: jest.MockedFunction<
    (fn: (tx: unknown) => Promise<unknown>) => Promise<unknown>
  >;

  beforeEach(() => {
    findMany = jest.fn<() => Promise<unknown[]>>();
    updateMany = jest.fn<(args: unknown) => Promise<{ count: number }>>();
    userUpdate = jest.fn<(args: unknown) => Promise<unknown>>();
    transaction = jest.fn(async (fn) => {
      const tx = {
        bet: { findMany, updateMany },
        user: { update: userUpdate },
      };
      return fn(tx);
    });

    updateMany.mockResolvedValue({ count: 1 });
    userUpdate.mockResolvedValue({});

    service = new BetService(
      { $transaction: transaction } as unknown as PrismaService,
      {} as PandaScoreService,
    );
  });

  it('draw: marks ACTIVE bets DRAW and refunds stake', async () => {
    findMany.mockResolvedValue([
      { id: 1, userId: 10, amount: decimal(15), result: 'ACTIVE' },
      { id: 2, userId: 11, amount: decimal(25), result: 'ACTIVE' },
    ]);

    const result = await service.drawPandaMatch(MATCH_ID);

    expect(result).toEqual({ drawn: 2 });
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, result: 'ACTIVE' },
        data: expect.objectContaining({ result: 'DRAW' }),
      }),
    );
    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 10 },
        data: { balance: { increment: expect.anything() } },
      }),
    );
    expect(userUpdate).toHaveBeenCalledTimes(2);
  });

  it('refund: marks ACTIVE bets CANCELLED and refunds stake', async () => {
    findMany.mockResolvedValue([
      { id: 3, userId: 12, amount: decimal(40), result: 'ACTIVE' },
    ]);

    const result = await service.refundPandaMatch(MATCH_ID);

    expect(result).toEqual({ refunded: 1 });
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ result: 'CANCELLED' }),
      }),
    );
    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 12 },
        data: { balance: { increment: expect.anything() } },
      }),
    );
  });

  it('draw: skips bets already settled by a concurrent run', async () => {
    findMany.mockResolvedValue([
      { id: 1, userId: 10, amount: decimal(15), result: 'ACTIVE' },
    ]);
    updateMany.mockResolvedValue({ count: 0 });

    const result = await service.drawPandaMatch(MATCH_ID);

    expect(result).toEqual({ drawn: 0 });
    expect(userUpdate).not.toHaveBeenCalled();
  });
});
