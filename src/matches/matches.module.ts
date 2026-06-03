import { Module } from '@nestjs/common';
import { PandaScoreModule } from '../panda-score/panda-score.module';
import { MatchesController } from './matches.controller';
import { MatchesService } from './matches.service';

@Module({
  imports: [PandaScoreModule],
  providers: [MatchesService],
  controllers: [MatchesController],
})
export class MatchesModule {}
