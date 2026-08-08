import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookBetDto } from './dto/book-bet.dto';
import {
  ListBetsQueryDto,
  BET_STATUS_DB_KEY,
  toBetDbField,
} from './dto/list-bets.query.dto';
import { toBetHistoryItem, BetHistoryItem } from './bet-history.mapper';
import { PandaScoreService } from '../panda-score/panda-score.service';
import { toAppMatchDto } from '../panda-score/panda-match.mapper';
import { Bet, Prisma } from '../../generated/prisma/client';

@Injectable()
export class BetService {
  private readonly logger = new Logger(BetService.name);

  constructor(
    private prisma: PrismaService,
    private pandaScore: PandaScoreService,
  ) {}

  async findAll(
    query: ListBetsQueryDto,
  ): Promise<{ data: BetHistoryItem[]; total: number }> {
    const page = query.page ?? 1;
    const perPage = query.perPage ?? 20;
    const sortField = toBetDbField(query.sortField ?? 'createdAt');
    const sortOrder = (query.sortOrder ?? 'DESC').toLowerCase() as
      | 'asc'
      | 'desc';

    const where: Prisma.BetWhereInput = {};
    if (query.status) where[BET_STATUS_DB_KEY] = query.status;
    if (query.userId) where.userId = query.userId;
    if (query.pandaMatchId) where.pandaMatchId = query.pandaMatchId;
    if (query.createdFrom || query.createdTo) {
      where.createdAt = {
        ...(query.createdFrom ? { gte: new Date(query.createdFrom) } : {}),
        ...(query.createdTo ? { lte: new Date(query.createdTo) } : {}),
      };
    }

    const [bets, total] = await this.prisma.$transaction([
      this.prisma.bet.findMany({
        where,
        orderBy: { [sortField]: sortOrder },
        skip: (page - 1) * perPage,
        take: perPage,
        include: { user: true },
      }),
      this.prisma.bet.count({ where }),
    ]);

    return { data: bets.map(toBetHistoryItem), total };
  }

  async findUserBets(userId: number) {
    const bets = await this.prisma.bet.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return bets.map(toBetHistoryItem);
  }

  private async loadBettableMatch(pandaMatchId: number) {
    const raw = await this.pandaScore.getMatch(pandaMatchId);
    const match = toAppMatchDto(raw);
    if (!match) {
      throw new NotFoundException('Match not found or not supported');
    }
    if (!match.bettable) {
      throw new BadRequestException(
        `Match is not open for betting (status: ${match.status})`,
      );
    }
    return match;
  }

  private assertIdempotentPayloadMatch(existing: Bet, dto: BookBetDto): void {
    const amountMatches = existing.amount.equals(dto.amount);
    if (
      existing.pandaMatchId !== dto.pandaMatchId ||
      existing.team !== dto.team ||
      !amountMatches
    ) {
      throw new ConflictException(
        'Idempotency key already used with a different bet payload',
      );
    }
  }

  async book(userId: number, dto: BookBetDto) {
    if (dto.idempotencyKey) {
      const existing = await this.prisma.bet.findFirst({
        where: { userId, idempotencyKey: dto.idempotencyKey },
      });
      if (existing) {
        this.assertIdempotentPayloadMatch(existing, dto);
        return toBetHistoryItem(existing);
      }
    }

    const match = await this.loadBettableMatch(dto.pandaMatchId);

    if (dto.team !== match.teamA && dto.team !== match.teamB) {
      throw new BadRequestException(
        `Team must be either "${match.teamA}" or "${match.teamB}"`,
      );
    }

    const teamId = dto.team === match.teamA ? match.teamAId : match.teamBId;

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const stillBettable = await this.loadBettableMatch(
            dto.pandaMatchId,
          ).catch(() => null);
          if (!stillBettable) {
            throw new BadRequestException(
              'Match is no longer open for betting',
            );
          }

          let updatedUser: { id: number } | null = null;
          try {
            updatedUser = await tx.user.update({
              where: { id: userId, balance: { gte: dto.amount } },
              data: { balance: { decrement: dto.amount } },
              select: { id: true },
            });
          } catch {
            const user = await tx.user.findUnique({
              where: { id: userId },
              select: { id: true },
            });
            if (!user) throw new BadRequestException('User not found');
            throw new BadRequestException('Insufficient balance');
          }
          if (!updatedUser) throw new InternalServerErrorException();

          const bet = await tx.bet.create({
            data: {
              userId,
              pandaMatchId: match.pandaMatchId,
              amount: dto.amount,
              team: dto.team,
              teamId,
              multiplier: match.multiplier,
              idempotencyKey: dto.idempotencyKey,
              teamA: match.teamA,
              teamB: match.teamB,
              teamAId: match.teamAId,
              teamBId: match.teamBId,
              teamAImage: match.teamAImage,
              teamBImage: match.teamBImage,
              videogameName: match.videogameName,
              leagueName: match.leagueName,
              scheduledAt: new Date(match.scheduledAt),
            },
          });

          return toBetHistoryItem(bet);
        },
        { timeout: 15_000 },
      );
    } catch (err) {
      if (
        dto.idempotencyKey &&
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        const existing = await this.prisma.bet.findFirst({
          where: { userId, idempotencyKey: dto.idempotencyKey },
        });
        if (existing) {
          this.assertIdempotentPayloadMatch(existing, dto);
          return toBetHistoryItem(existing);
        }
      }
      throw err;
    }
  }

  async settlePandaMatch(pandaMatchId: number, winnerTeamId: number) {
    return this.prisma.$transaction(async (tx) => {
      const bets = await tx.bet.findMany({
        where: { pandaMatchId, result: 'ACTIVE' },
      });

      if (bets.length === 0) {
        return { settled: 0 };
      }

      const winnerIsKnownSide = bets.some(
        (bet) => bet.teamAId === winnerTeamId || bet.teamBId === winnerTeamId,
      );
      if (!winnerIsKnownSide) {
        this.logger.error(
          `Unknown winnerTeamId ${winnerTeamId} for match ${pandaMatchId} ` +
            `(side ids: ${[
              ...new Set(bets.flatMap((b) => [b.teamAId, b.teamBId])),
            ].join(', ')}) — leaving bets ACTIVE`,
        );
        return { settled: 0 };
      }

      let settled = 0;

      for (const bet of bets) {
        const isWin = bet.teamId === winnerTeamId;
        const result = isWin ? 'WIN' : 'LOSE';
        const payout = isWin
          ? bet.amount.times(bet.multiplier)
          : new Prisma.Decimal(0);

        // Guard against a concurrent settlement run (e.g. another replica)
        const { count } = await tx.bet.updateMany({
          where: { id: bet.id, result: 'ACTIVE' },
          data: { result, payout },
        });
        if (count === 0) continue;
        settled++;

        if (isWin && payout.greaterThan(0)) {
          await tx.user.update({
            where: { id: bet.userId },
            data: { balance: { increment: payout } },
          });
        }
      }

      return { settled };
    });
  }

  async drawPandaMatch(pandaMatchId: number) {
    return this.prisma.$transaction(async (tx) => {
      const bets = await tx.bet.findMany({
        where: { pandaMatchId, result: 'ACTIVE' },
      });

      let drawn = 0;
      for (const bet of bets) {
        const { count } = await tx.bet.updateMany({
          where: { id: bet.id, result: 'ACTIVE' },
          data: { result: 'DRAW', payout: bet.amount },
        });
        if (count === 0) continue;
        drawn++;

        await tx.user.update({
          where: { id: bet.userId },
          data: { balance: { increment: bet.amount } },
        });
      }

      return { drawn };
    });
  }

  async refundPandaMatch(pandaMatchId: number) {
    return this.prisma.$transaction(async (tx) => {
      const bets = await tx.bet.findMany({
        where: { pandaMatchId, result: 'ACTIVE' },
      });

      let refunded = 0;
      for (const bet of bets) {
        const { count } = await tx.bet.updateMany({
          where: { id: bet.id, result: 'ACTIVE' },
          data: { result: 'CANCELLED', payout: bet.amount },
        });
        if (count === 0) continue;
        refunded++;

        await tx.user.update({
          where: { id: bet.userId },
          data: { balance: { increment: bet.amount } },
        });
      }

      return { refunded };
    });
  }
}
