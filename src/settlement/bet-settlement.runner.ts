import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PandaScoreService } from '../panda-score/panda-score.service';
import { BetService } from '../bet/bet.service';
import { PandaRawMatch } from '../panda-score/panda-score.types';

@Injectable()
export class BetSettlementRunner {
  private readonly logger = new Logger(BetSettlementRunner.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pandaScore: PandaScoreService,
    private readonly betService: BetService,
  ) {}

  async processMatch(raw: PandaRawMatch): Promise<void> {
    const { id: pandaMatchId, status, winner } = raw;
    const ctx = { pandaMatchId, status };

    if (status === 'finished') {
      const winnerTeamId = winner?.id;
      if (typeof winnerTeamId === 'number') {
        const { settled } = await this.betService.settlePandaMatch(
          pandaMatchId,
          winnerTeamId,
        );
        this.logger.log({ ...ctx, settled, winnerTeamId });
        return;
      }

      if (this.isConfirmedDraw(raw)) {
        const { drawn } = await this.betService.drawPandaMatch(pandaMatchId);
        this.logger.log({ ...ctx, drawn, msg: 'Draw detected — refunded' });
        return;
      }

      this.logger.warn({
        ...ctx,
        msg: 'Finished match has no winner yet — will retry next tick',
      });
    } else if (status === 'canceled' || status === 'postponed') {
      const { refunded } = await this.betService.refundPandaMatch(pandaMatchId);
      this.logger.log({ ...ctx, refunded });
    }
  }

  private isConfirmedDraw(raw: PandaRawMatch): boolean {
    const results = raw.results;
    if (!results || results.length !== 2) return false;
    const [a, b] = results;
    if (typeof a.score !== 'number' || typeof b.score !== 'number') {
      return false;
    }
    return a.score === b.score;
  }

  async pollAndSettle(maxConcurrent = 5): Promise<void> {
    const rows = await this.prisma.bet.findMany({
      where: { result: 'ACTIVE' },
      distinct: ['pandaMatchId'],
      select: { pandaMatchId: true },
    });

    if (rows.length === 0) return;

    this.logger.log(
      `Settlement tick: ${rows.length} active match(es) to check`,
    );

    for (let i = 0; i < rows.length; i += maxConcurrent) {
      const batch = rows.slice(i, i + maxConcurrent);
      await Promise.allSettled(
        batch.map(async ({ pandaMatchId }) => {
          try {
            const raw = await this.pandaScore.getMatch(pandaMatchId);
            await this.processMatch(raw);
          } catch (err) {
            this.logger.error({
              pandaMatchId,
              msg: 'Failed to process match — will retry next tick',
              error: (err as Error).message,
            });
          }
        }),
      );
    }
  }
}
