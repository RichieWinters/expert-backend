import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PandaScoreService } from './panda-score.service';

@Module({
  imports: [ConfigModule, HttpModule.register({ timeout: 15_000 })],
  providers: [PandaScoreService],
  exports: [PandaScoreService],
})
export class PandaScoreModule {}
