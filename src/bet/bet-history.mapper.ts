import { Bet, BetResult } from '../../generated/prisma/client';

export type HistoryBetStatus = 'ACTIVE' | 'WIN' | 'LOSE' | 'CANCELLED';

const RESULT_TO_HISTORY_STATUS: Record<BetResult, HistoryBetStatus> = {
  ACTIVE: 'ACTIVE',
  WIN: 'WIN',
  LOSE: 'LOSE',
  CANCELLED: 'CANCELLED',
};

export type BetHistoryItem = {
  id: number;
  status: HistoryBetStatus;
  title: string;
  teamA: string;
  teamB: string;
  pickedTeam: string;
  teamAImage: string | null;
  teamBImage: string | null;
  scheduledAt: Date;
  amount: number;
  displayAmount: number; // Stake for active bets
  payout: number;
  multiplier: number;
  pandaMatchId: number;
  createdAt: Date;
};

export function toBetHistoryItem(bet: Bet): BetHistoryItem {
  const status = RESULT_TO_HISTORY_STATUS[bet.result];
  const displayAmount =
    bet.result === 'ACTIVE'
      ? bet.amount
      : bet.result === 'WIN'
        ? bet.payout
        : bet.result === 'LOSE'
          ? -bet.amount
          : bet.payout;

  return {
    id: bet.id,
    status,
    title: `${bet.videogameName}: ${bet.leagueName}`,
    teamA: bet.teamA,
    teamB: bet.teamB,
    pickedTeam: bet.team,
    teamAImage: bet.teamAImage,
    teamBImage: bet.teamBImage,
    scheduledAt: bet.scheduledAt,
    amount: bet.amount,
    displayAmount,
    payout: bet.payout,
    multiplier: bet.multiplier,
    pandaMatchId: bet.pandaMatchId,
    createdAt: bet.createdAt,
  };
}
