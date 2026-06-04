import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { PandaScoreModule } from '../panda-score/panda-score.module';
import { BetService } from './bet.service';
import { BetController } from './bet.controller';

@Module({
  imports: [PrismaModule, PandaScoreModule],
  providers: [BetService],
  controllers: [BetController],
  exports: [BetService],
})
export class BetModule {}
