import { HttpService } from '@nestjs/axios';
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import { VideogameSlug } from './videogame.constants';
import { PandaRawIncident, PandaRawMatch } from './panda-score.types';

type MatchListKind = 'upcoming' | 'running' | 'past';

@Injectable()
export class PandaScoreService {
  private readonly logger = new Logger(PandaScoreService.name);

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  private get baseUrl(): string {
    return (
      this.config.get<string>('PANDASCORE_BASE_URL') ??
      'https://api.pandascore.co'
    );
  }

  private get token(): string {
    return this.config.getOrThrow<string>('PANDASCORE_API_TOKEN');
  }

  private async fetch<T>(
    path: string,
    params?: Record<string, string | number>,
  ): Promise<T> {
    try {
      const { data } = await firstValueFrom(
        this.http.get<T>(`${this.baseUrl}${path}`, {
          headers: { Authorization: `Bearer ${this.token}` },
          params,
        }),
      );
      return data;
    } catch (err) {
      const axiosErr = err as AxiosError;
      this.logger.error(
        `PandaScore ${path} failed: ${axiosErr.message}`,
        axiosErr.response?.data,
      );
      throw new ServiceUnavailableException('PandaScore API unavailable');
    }
  }

  private listMatches(
    kind: MatchListKind,
    videogameSlug: VideogameSlug,
    perPage = 50,
    extraParams?: Record<string, string | number>,
  ) {
    return this.fetch<PandaRawMatch[]>(`/matches/${kind}`, {
      per_page: perPage,
      'filter[videogame]': videogameSlug,
      ...extraParams,
    });
  }

  getUpcomingMatches(videogameSlug: VideogameSlug, perPage = 50) {
    return this.listMatches('upcoming', videogameSlug, perPage);
  }

  getRunningMatches(videogameSlug: VideogameSlug, perPage = 50) {
    return this.listMatches('running', videogameSlug, perPage);
  }

  getFinishedMatches(videogameSlug: VideogameSlug, perPage = 50) {
    return this.listMatches('past', videogameSlug, perPage, {
      'filter[status]': 'finished',
    });
  }

  getMatch(pandaMatchId: number) {
    return this.fetch<PandaRawMatch>(`/matches/${pandaMatchId}`);
  }

  getIncidents(since: Date) {
    return this.fetch<PandaRawIncident[]>('/incidents', {
      since: since.toISOString(),
    });
  }
}
