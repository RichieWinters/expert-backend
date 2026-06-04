import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { PandaScoreModule } from '../panda-score/panda-score.module';
import { BetModule } from '../bet/bet.module';
import { BetSettlementRunner } from './bet-settlement.runner';
import { SettlementCron } from './settlement.cron';

@Module({
  imports: [PrismaModule, PandaScoreModule, BetModule],
  providers: [BetSettlementRunner, SettlementCron],
})
export class SettlementModule {}
