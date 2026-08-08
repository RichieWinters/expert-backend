import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { BetSettlementRunner } from './bet-settlement.runner';
import { PrismaService } from '../prisma/prisma.service';
import { PandaScoreService } from '../panda-score/panda-score.service';
import { BetService } from '../bet/bet.service';
import { PandaRawMatch } from '../panda-score/panda-score.types';

describe('BetSettlementRunner.processMatch (team ID)', () => {
  const MATCH_ID = 1246497;
  const TEAM_A_ID = 1001;
  const TEAM_B_ID = 1002;

  let runner: BetSettlementRunner;
  let settlePandaMatch: jest.MockedFunction<
    (pandaMatchId: number, winnerTeamId: number) => Promise<{ settled: number }>
  >;
  let drawPandaMatch: jest.MockedFunction<
    (pandaMatchId: number) => Promise<{ drawn: number }>
  >;
  let refundPandaMatch: jest.MockedFunction<
    (pandaMatchId: number) => Promise<{ refunded: number }>
  >;
  let warn: jest.MockedFunction<(message: unknown) => void>;

  function baseMatch(overrides: Partial<PandaRawMatch> = {}): PandaRawMatch {
    return {
      id: MATCH_ID,
      status: 'finished',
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
      ...overrides,
    };
  }

  beforeEach(() => {
    settlePandaMatch =
      jest.fn<
        (
          pandaMatchId: number,
          winnerTeamId: number,
        ) => Promise<{ settled: number }>
      >();
    drawPandaMatch =
      jest.fn<(pandaMatchId: number) => Promise<{ drawn: number }>>();
    refundPandaMatch =
      jest.fn<(pandaMatchId: number) => Promise<{ refunded: number }>>();

    settlePandaMatch.mockResolvedValue({ settled: 2 });
    drawPandaMatch.mockResolvedValue({ drawn: 0 });
    refundPandaMatch.mockResolvedValue({ refunded: 0 });

    const betService = {
      settlePandaMatch,
      drawPandaMatch,
      refundPandaMatch,
    } as unknown as BetService;

    runner = new BetSettlementRunner(
      {} as PrismaService,
      {} as PandaScoreService,
      betService,
    );

    warn = jest.fn<(message: unknown) => void>();
    (
      runner as unknown as { logger: { warn: typeof warn; log: jest.Mock } }
    ).logger = {
      warn,
      log: jest.fn(),
    };
  });

  it('passes winner.id to settlePandaMatch', async () => {
    await runner.processMatch(
      baseMatch({
        winner: { id: TEAM_A_ID, name: 'Alpha Esports Renamed' },
      }),
    );

    expect(settlePandaMatch).toHaveBeenCalledTimes(1);
    expect(settlePandaMatch).toHaveBeenCalledWith(MATCH_ID, TEAM_A_ID);
    expect(settlePandaMatch).not.toHaveBeenCalledWith(
      MATCH_ID,
      expect.any(String),
    );
    expect(drawPandaMatch).not.toHaveBeenCalled();
  });

  it('does not settle when finished but winner.id is missing ', async () => {
    await runner.processMatch(
      baseMatch({
        winner: { name: 'Alpha' },
      }),
    );

    expect(settlePandaMatch).not.toHaveBeenCalled();
    expect(drawPandaMatch).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        pandaMatchId: MATCH_ID,
        msg: expect.stringMatching(/no winner|retry/i),
      }),
    );
  });

  it('does not settle when winner is null ', async () => {
    await runner.processMatch(
      baseMatch({
        winner: null,
        results: [
          { team_id: TEAM_A_ID, score: 1 },
          { team_id: TEAM_B_ID, score: 0 },
        ],
      }),
    );

    expect(settlePandaMatch).not.toHaveBeenCalled();
    expect(drawPandaMatch).not.toHaveBeenCalled();
  });

  it('still draws on confirmed equal scores when there is no winner id', async () => {
    await runner.processMatch(
      baseMatch({
        winner: null,
        results: [
          { team_id: TEAM_A_ID, score: 1 },
          { team_id: TEAM_B_ID, score: 1 },
        ],
      }),
    );

    expect(settlePandaMatch).not.toHaveBeenCalled();
    expect(drawPandaMatch).toHaveBeenCalledWith(MATCH_ID);
  });

  it('refunds canceled matches without calling settle', async () => {
    await runner.processMatch(baseMatch({ status: 'canceled', winner: null }));

    expect(refundPandaMatch).toHaveBeenCalledWith(MATCH_ID);
    expect(settlePandaMatch).not.toHaveBeenCalled();
  });
});
