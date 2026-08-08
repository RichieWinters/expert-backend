import { describe, it, expect } from '@jest/globals';
import { toAppMatchDto } from './panda-match.mapper';
import { PandaRawMatch } from './panda-score.types';

describe('toAppMatchDto (team IDs)', () => {
  const TEAM_A_ID = 1001;
  const TEAM_B_ID = 1002;

  function rawMatch(overrides: Partial<PandaRawMatch> = {}): PandaRawMatch {
    return {
      id: 1246497,
      status: 'not_started',
      scheduled_at: '2026-08-01T12:00:00Z',
      opponents: [
        {
          type: 'Team',
          opponent: {
            id: TEAM_A_ID,
            name: 'Alpha',
            image_url: 'https://example.com/a.png',
          },
        },
        {
          type: 'Team',
          opponent: {
            id: TEAM_B_ID,
            name: 'Beta',
            image_url: 'https://example.com/b.png',
          },
        },
      ],
      videogame: { name: 'Counter-Strike', slug: 'cs-go' },
      league: { name: 'Test League' },
      ...overrides,
    };
  }

  it('includes teamAId and teamBId from opponents', () => {
    const dto = toAppMatchDto(rawMatch());

    expect(dto).not.toBeNull();
    expect(dto).toEqual(
      expect.objectContaining({
        pandaMatchId: 1246497,
        teamA: 'Alpha',
        teamB: 'Beta',
        teamAId: TEAM_A_ID,
        teamBId: TEAM_B_ID,
      }),
    );
  });

  it('returns null when an opponent id is missing', () => {
    const dto = toAppMatchDto(
      rawMatch({
        opponents: [
          {
            type: 'Team',
            opponent: { id: TEAM_A_ID, name: 'Alpha' },
          },
          {
            type: 'Team',
            // id intentionally absent
            opponent: { name: 'Beta' } as {
              id: number;
              name: string;
            },
          },
        ],
      }),
    );

    expect(dto).toBeNull();
  });
});
