import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { BetService } from './bet.service';
import { PrismaService } from '../prisma/prisma.service';
import { PandaScoreService } from '../panda-score/panda-score.service';

describe('BetService.settlePandaMatch (team ID)', () => {
  const MATCH_ID = 1246497;
  const TEAM_A_ID = 1001;
  const TEAM_B_ID = 1002;
  const UNKNOWN_WINNER_ID = 9999;

  type DecimalLike = {
    times: (m: number | DecimalLike) => DecimalLike;
    greaterThan: (n: number) => boolean;
    toNumber?: () => number;
  };

  function decimal(value: number): DecimalLike {
    return {
      times: (m) =>
        decimal(value * (typeof m === 'number' ? m : (m.toNumber?.() ?? 0))),
      greaterThan: (n) => value > n,
      toNumber: () => value,
    };
  }

  type ActiveBet = {
    id: number;
    userId: number;
    team: string;
    teamId: number;
    teamAId: number;
    teamBId: number;
    amount: DecimalLike;
    multiplier: DecimalLike;
    result: 'ACTIVE';
  };

  let service: BetService;
  let findMany: jest.MockedFunction<() => Promise<ActiveBet[]>>;
  let updateMany: jest.MockedFunction<
    (args: {
      where: { id: number; result: string };
      data: { result: string; payout: unknown };
    }) => Promise<{ count: number }>
  >;
  let userUpdate: jest.MockedFunction<(args: unknown) => Promise<unknown>>;
  let transaction: jest.MockedFunction<
    (fn: (tx: unknown) => Promise<unknown>) => Promise<unknown>
  >;
  let warn: jest.MockedFunction<(message: string) => void>;
  let error: jest.MockedFunction<(message: string) => void>;

  function settle(winnerTeamId: number) {
    return (
      service as unknown as {
        settlePandaMatch: (
          pandaMatchId: number,
          winnerTeamId: number,
        ) => Promise<{ settled: number }>;
      }
    ).settlePandaMatch(MATCH_ID, winnerTeamId);
  }

  function makeBet(
    overrides: Partial<ActiveBet> & Pick<ActiveBet, 'id' | 'userId' | 'teamId'>,
  ): ActiveBet {
    return {
      team: overrides.teamId === TEAM_A_ID ? 'Alpha' : 'Beta',
      teamAId: TEAM_A_ID,
      teamBId: TEAM_B_ID,
      amount: decimal(10),
      multiplier: decimal(1.9),
      result: 'ACTIVE',
      ...overrides,
    };
  }

  beforeEach(() => {
    findMany = jest.fn<() => Promise<ActiveBet[]>>();
    updateMany =
      jest.fn<
        (args: {
          where: { id: number; result: string };
          data: { result: string; payout: unknown };
        }) => Promise<{ count: number }>
      >();
    userUpdate = jest.fn<(args: unknown) => Promise<unknown>>();
    transaction = jest.fn(async (fn) => {
      const tx = {
        bet: { findMany, updateMany },
        user: { update: userUpdate },
      };
      return fn(tx);
    });

    service = new BetService(
      { $transaction: transaction } as unknown as PrismaService,
      {} as PandaScoreService,
    );

    warn = jest.fn<(message: string) => void>();
    error = jest.fn<(message: string) => void>();
    (
      service as unknown as {
        logger: { warn: typeof warn; error: typeof error };
      }
    ).logger = { warn, error };

    updateMany.mockResolvedValue({ count: 1 });
    userUpdate.mockResolvedValue({});
  });

  it('marks bets WIN/LOSE by teamId and pays winners', async () => {
    findMany.mockResolvedValue([
      makeBet({
        id: 1,
        userId: 10,
        teamId: TEAM_A_ID,
        team: 'Renamed Alpha',
      }),
      makeBet({
        id: 2,
        userId: 11,
        teamId: TEAM_B_ID,
        team: 'Renamed Beta',
      }),
    ]);

    const result = await settle(TEAM_A_ID);

    expect(result).toEqual({ settled: 2 });
    expect(updateMany).toHaveBeenCalledTimes(2);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, result: 'ACTIVE' },
        data: expect.objectContaining({ result: 'WIN' }),
      }),
    );
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 2, result: 'ACTIVE' },
        data: expect.objectContaining({ result: 'LOSE' }),
      }),
    );
    expect(userUpdate).toHaveBeenCalledTimes(1);
    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 10 },
        data: { balance: { increment: expect.anything() } },
      }),
    );
  });

  it('does not use team names — ID match wins even when names differ from winner label', async () => {
    findMany.mockResolvedValue([
      makeBet({
        id: 1,
        userId: 10,
        teamId: TEAM_A_ID,
        team: 'Completely Different String',
      }),
    ]);

    const result = await settle(TEAM_A_ID);

    expect(result).toEqual({ settled: 1 });
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ result: 'WIN' }),
      }),
    );
  });

  it('fail-closed: unknown winnerTeamId leaves all bets ACTIVE', async () => {
    findMany.mockResolvedValue([
      makeBet({ id: 1, userId: 10, teamId: TEAM_A_ID }),
      makeBet({ id: 2, userId: 11, teamId: TEAM_B_ID }),
    ]);

    const result = await settle(UNKNOWN_WINNER_ID);

    expect(result).toEqual({ settled: 0 });
    expect(updateMany).not.toHaveBeenCalled();
    expect(userUpdate).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(
      expect.stringMatching(/winnerTeamId|winner team id|unknown winner/i),
    );
  });

  it('fail-closed: winnerTeamId not equal to either snapshotted side leaves bets ACTIVE', async () => {
    findMany.mockResolvedValue([
      makeBet({
        id: 1,
        userId: 10,
        teamId: TEAM_A_ID,
        teamAId: TEAM_A_ID,
        teamBId: TEAM_B_ID,
      }),
    ]);

    const result = await settle(5555);

    expect(result).toEqual({ settled: 0 });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('no-op when there are no ACTIVE bets', async () => {
    findMany.mockResolvedValue([]);

    const result = await settle(TEAM_A_ID);

    expect(result).toEqual({ settled: 0 });
    expect(updateMany).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('skips bets already settled by a concurrent run', async () => {
    findMany.mockResolvedValue([
      makeBet({ id: 1, userId: 10, teamId: TEAM_A_ID }),
      makeBet({ id: 2, userId: 11, teamId: TEAM_B_ID }),
    ]);
    updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });

    const result = await settle(TEAM_A_ID);

    expect(result).toEqual({ settled: 1 });
    expect(userUpdate).not.toHaveBeenCalled();
  });
});
