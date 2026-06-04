import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BetSettlementRunner } from './bet-settlement.runner';

// Env vars:
//   SETTLEMENT_ENABLED             – must equal "true" to activate
//   SETTLEMENT_POLL_INTERVAL_MS    – poll cadence in ms
//   SETTLEMENT_MAX_CONCURRENT_PANDA – max parallel PandaScore calls

@Injectable()
export class SettlementCron implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SettlementCron.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly runner: BetSettlementRunner,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    if (this.config.get<string>('SETTLEMENT_ENABLED') !== 'true') {
      this.logger.warn(
        'Settlement cron disabled — set SETTLEMENT_ENABLED=true to activate',
      );
      return;
    }

    const intervalMs = parseInt(
      this.config.get<string>('SETTLEMENT_POLL_INTERVAL_MS') ?? '60000',
      10,
    );
    const maxConcurrent = parseInt(
      this.config.get<string>('SETTLEMENT_MAX_CONCURRENT_PANDA') ?? '5',
      10,
    );

    this.logger.log(
      `Settlement cron active — interval ${intervalMs}ms, maxConcurrent ${maxConcurrent}`,
    );

    this.timer = setInterval(() => {
      this.runner.pollAndSettle(maxConcurrent).catch((err: Error) => {
        this.logger.error('Settlement tick threw unexpectedly', err.stack);
      });
    }, intervalMs);
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
