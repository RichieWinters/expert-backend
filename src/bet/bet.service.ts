import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookBetDto } from './dto/book-bet.dto';
import { toBetHistoryItem } from './bet-history.mapper';
import { PandaScoreService } from '../panda-score/panda-score.service';
import { toAppMatchDto } from '../panda-score/panda-match.mapper';

@Injectable()
export class BetService {
  constructor(
    private prisma: PrismaService,
    private pandaScore: PandaScoreService,
  ) {}

  async findAll() {
    const bets = await this.prisma.bet.findMany({
      include: { user: { select: { id: true, name: true } } },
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

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException('User not found');

    if (user.balance < dto.amount) {
      throw new BadRequestException('Insufficient balance');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { balance: user.balance - dto.amount },
      });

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
        include: { user: true },
      });

      for (const bet of bets) {
        const isWin = bet.team === winnerTeam;
        const result = isWin ? 'WIN' : 'LOSE';
        const payout = isWin ? bet.amount * bet.multiplier : 0;

        await tx.bet.update({
          where: { id: bet.id },
          data: { result, payout },
        });

        if (isWin && payout > 0) {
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
