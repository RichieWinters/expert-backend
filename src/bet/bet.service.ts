import {
  Injectable,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookBetDto } from './dto/book-bet.dto';
import { toBetHistoryItem } from './bet-history.mapper';
import { PandaScoreService } from '../panda-score/panda-score.service';
import { toAppMatchDto } from '../panda-score/panda-match.mapper';
import { Prisma } from '../../generated/prisma/client';

@Injectable()
export class BetService {
  constructor(
    private prisma: PrismaService,
    private pandaScore: PandaScoreService,
  ) {}

  async findAll() {
    const bets = await this.prisma.bet.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return bets.map(toBetHistoryItem);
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

  async book(userId: number, dto: BookBetDto) {
    const match = await this.loadBettableMatch(dto.pandaMatchId);

    if (dto.team !== match.teamA && dto.team !== match.teamB) {
      throw new BadRequestException(
        `Team must be either "${match.teamA}" or "${match.teamB}"`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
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
          teamA: match.teamA,
          teamB: match.teamB,
          teamAImage: match.teamAImage,
          teamBImage: match.teamBImage,
          videogameName: match.videogameName,
          leagueName: match.leagueName,
          scheduledAt: new Date(match.scheduledAt),
        },
      });

      return toBetHistoryItem(bet);
    });
  }

  async settlePandaMatch(pandaMatchId: number, winnerTeam: string) {
    return this.prisma.$transaction(async (tx) => {
      const bets = await tx.bet.findMany({
        where: { pandaMatchId, result: 'ACTIVE' },
      });

      for (const bet of bets) {
        const isWin = bet.team === winnerTeam;
        const result = isWin ? 'WIN' : 'LOSE';
        const payout = isWin
          ? bet.amount.times(bet.multiplier)
          : new Prisma.Decimal(0);

        await tx.bet.update({
          where: { id: bet.id },
          data: { result, payout },
        });

        if (isWin && payout.greaterThan(0)) {
          await tx.user.update({
            where: { id: bet.userId },
            data: { balance: { increment: payout } },
          });
        }
      }

      return { settled: bets.length };
    });
  }

  async refundPandaMatch(pandaMatchId: number) {
    return this.prisma.$transaction(async (tx) => {
      const bets = await tx.bet.findMany({
        where: { pandaMatchId, result: 'ACTIVE' },
      });

      for (const bet of bets) {
        await tx.bet.update({
          where: { id: bet.id },
          data: { result: 'CANCELLED', payout: bet.amount },
        });

        await tx.user.update({
          where: { id: bet.userId },
          data: { balance: { increment: bet.amount } },
        });
      }

      return { refunded: bets.length };
    });
  }
}
