import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MatchesService } from './matches.service';
import { PandaScoreService } from '../panda-score/panda-score.service';
import { PandaRawMatch } from '../panda-score/panda-score.types';

describe('MatchesService', () => {
  const TEAM_A_ID = 1001;
  const TEAM_B_ID = 1002;

  function rawMatch(
    id: number,
    status: string,
    scheduledAt: string,
  ): PandaRawMatch {
    return {
      id,
      status,
      scheduled_at: scheduledAt,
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
    };
  }

  let service: MatchesService;
  let getUpcomingMatches: jest.MockedFunction<
    (slug: string) => Promise<PandaRawMatch[]>
  >;
  let getRunningMatches: jest.MockedFunction<
    (slug: string) => Promise<PandaRawMatch[]>
  >;
  let getMatch: jest.MockedFunction<(id: number) => Promise<PandaRawMatch>>;

  beforeEach(() => {
    getUpcomingMatches = jest.fn<(slug: string) => Promise<PandaRawMatch[]>>();
    getRunningMatches = jest.fn<(slug: string) => Promise<PandaRawMatch[]>>();
    getMatch = jest.fn<(id: number) => Promise<PandaRawMatch>>();

    service = new MatchesService({
      getUpcomingMatches,
      getRunningMatches,
      getMatch,
    } as unknown as PandaScoreService);
  });

  it('lists supported videogames', () => {
    const games = service.listVideogames();
    expect(games.length).toBeGreaterThan(0);
    expect(games[0]).toEqual(
      expect.objectContaining({
        slug: expect.any(String),
        apiGame: expect.any(String),
      }),
    );
  });

  it('rejects unsupported videogame slug', async () => {
    await expect(service.listSchedule('chess')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('merges upcoming+running, filters to bettable, sorts by schedule', async () => {
    getUpcomingMatches.mockResolvedValue([
      rawMatch(2, 'not_started', '2026-08-02T12:00:00Z'),
      rawMatch(1, 'finished', '2026-08-01T12:00:00Z'),
    ]);
    getRunningMatches.mockResolvedValue([
      rawMatch(3, 'running', '2026-08-01T18:00:00Z'),
    ]);

    const matches = await service.listSchedule('cs-go');

    expect(getUpcomingMatches).toHaveBeenCalledWith('cs-go');
    expect(getRunningMatches).toHaveBeenCalledWith('cs-go');
    expect(matches.map((m) => m.pandaMatchId)).toEqual([3, 2]);
    expect(matches.every((m) => m.bettable)).toBe(true);
  });

  it('includes non-bettable when requested', async () => {
    getUpcomingMatches.mockResolvedValue([
      rawMatch(1, 'finished', '2026-08-01T12:00:00Z'),
    ]);
    getRunningMatches.mockResolvedValue([]);

    const matches = await service.listSchedule('cs-go', true);
    expect(matches).toHaveLength(1);
    expect(matches[0].bettable).toBe(false);
  });

  it('getById returns mapped match', async () => {
    getMatch.mockResolvedValue(
      rawMatch(9, 'not_started', '2026-08-01T12:00:00Z'),
    );

    const match = await service.getById(9);
    expect(match.pandaMatchId).toBe(9);
    expect(match.teamAId).toBe(TEAM_A_ID);
  });

  it('getById throws when match cannot be mapped', async () => {
    getMatch.mockResolvedValue({
      id: 9,
      status: 'not_started',
      scheduled_at: '2026-08-01T12:00:00Z',
      opponents: [],
      videogame: { name: 'Counter-Strike', slug: 'cs-go' },
    });

    await expect(service.getById(9)).rejects.toBeInstanceOf(NotFoundException);
  });
});
