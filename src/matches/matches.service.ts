import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppMatchDto, mapPandaMatches, toAppMatchDto } from '../panda-score/panda-match.mapper';
import { PandaScoreService } from '../panda-score/panda-score.service';
import {
  isVideogameSlug,
  PANDA_VIDEOGAMES,
  VideogameSlug,
} from '../panda-score/videogame.constants';

@Injectable()
export class MatchesService {
  constructor(private readonly pandaScore: PandaScoreService) {}

  listVideogames() {
    return PANDA_VIDEOGAMES.map((g) => ({
      slug: g.slug,
      apiGame: g.apiGame,
    }));
  }

  private parseVideogameSlug(videogame: string): VideogameSlug {
    if (!isVideogameSlug(videogame)) {
      throw new BadRequestException(
        `Unsupported videogame "${videogame}". Use one of: ${PANDA_VIDEOGAMES.map((g) => g.slug).join(', ')}`,
      );
    }
    return videogame;
  }

  private filterBettable(
    matches: AppMatchDto[],
    includeNonBettable?: boolean,
  ) {
    if (includeNonBettable) return matches;
    return matches.filter((m) => m.bettable);
  }

  async listSchedule(videogame: string, includeNonBettable?: boolean) {
    const slug = this.parseVideogameSlug(videogame);
    const [upcoming, running] = await Promise.all([
      this.pandaScore.getUpcomingMatches(slug),
      this.pandaScore.getRunningMatches(slug),
    ]);

    const matches = this.filterBettable(
      mapPandaMatches([...upcoming, ...running]),
      includeNonBettable,
    );

    matches.sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );

    return matches;
  }

  async getById(pandaMatchId: number) {
    const raw = await this.pandaScore.getMatch(pandaMatchId);
    const match = toAppMatchDto(raw);
    if (!match) {
      throw new NotFoundException('Match not found or unsupported videogame');
    }
    return match;
  }
}
