import {
  isBettablePandaStatus,
  isPandaMatchStatus,
  PandaMatchStatus,
} from './panda-status.mapper';
import { PandaRawMatch } from './panda-score.types';
import { pandaVideogameSlug } from './videogame.mapper';
import { VideogameSlug } from './videogame.constants';

export type AppMatchDto = {
  pandaMatchId: number;
  status: PandaMatchStatus;
  bettable: boolean;
  multiplier: number;
  teamA: string;
  teamB: string;
  teamAId: number;
  teamBId: number;
  teamAImage?: string;
  teamBImage?: string;
  videogameName: string;
  videogameSlug: VideogameSlug;
  leagueName: string;
  scheduledAt: string;
};

export const DEFAULT_MATCH_MULTIPLIER = 1.9;

function teamFromOpponents(match: PandaRawMatch, index: 0 | 1) {
  const row = match.opponents[index]?.opponent;
  return row?.name?.trim() ?? '';
}

function teamIdFromOpponents(
  match: PandaRawMatch,
  index: 0 | 1,
): number | null {
  const id = match.opponents[index]?.opponent?.id;
  return typeof id === 'number' && Number.isFinite(id) ? id : null;
}

function imageFromOpponents(match: PandaRawMatch, index: 0 | 1) {
  const url = match.opponents[index]?.opponent?.image_url;
  return url ?? undefined;
}

export function toAppMatchDto(match: PandaRawMatch): AppMatchDto | null {
  const videogameSlug = pandaVideogameSlug(match.videogame);
  if (!videogameSlug) return null;

  const teamA = teamFromOpponents(match, 0);
  const teamB = teamFromOpponents(match, 1);
  const teamAId = teamIdFromOpponents(match, 0);
  const teamBId = teamIdFromOpponents(match, 1);
  if (!teamA || !teamB || teamAId === null || teamBId === null) return null;

  if (!isPandaMatchStatus(match.status)) return null;
  const status: PandaMatchStatus = match.status;

  return {
    pandaMatchId: match.id,
    status,
    bettable: isBettablePandaStatus(status),
    multiplier: DEFAULT_MATCH_MULTIPLIER,
    teamA,
    teamB,
    teamAId,
    teamBId,
    teamAImage: imageFromOpponents(match, 0),
    teamBImage: imageFromOpponents(match, 1),
    videogameName: match.videogame?.name ?? videogameSlug,
    videogameSlug,
    leagueName: match.league?.name ?? 'Unknown league',
    scheduledAt: match.scheduled_at,
  };
}

export function mapPandaMatches(matches: PandaRawMatch[]): AppMatchDto[] {
  return matches.map(toAppMatchDto).filter((m): m is AppMatchDto => m !== null);
}
