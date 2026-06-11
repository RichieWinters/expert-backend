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

const DEFAULT_INTERVAL_MS = 60_000;
const DEFAULT_MAX_CONCURRENT = 5;

@Injectable()
export class SettlementCron implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SettlementCron.name);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor(
    private readonly runner: BetSettlementRunner,
    private readonly config: ConfigService,
  ) {}

  private parsePositiveInt(raw: string | undefined, fallback: number): number {
    const n = parseInt(raw ?? '', 10);
    if (!Number.isFinite(n) || n <= 0) {
      this.logger.warn(`Invalid value "${raw}" — falling back to ${fallback}`);
      return fallback;
    }
    return n;
  }

  onModuleInit() {
    if (this.config.get<string>('SETTLEMENT_ENABLED') !== 'true') {
      this.logger.warn(
        'Settlement cron disabled — set SETTLEMENT_ENABLED=true to activate',
      );
      return;
    }

    const intervalMs = this.parsePositiveInt(
      this.config.get<string>('SETTLEMENT_POLL_INTERVAL_MS'),
      DEFAULT_INTERVAL_MS,
    );
    const maxConcurrent = this.parsePositiveInt(
      this.config.get<string>('SETTLEMENT_MAX_CONCURRENT_PANDA'),
      DEFAULT_MAX_CONCURRENT,
    );

    this.logger.log(
      `Settlement cron active — interval ${intervalMs}ms, maxConcurrent ${maxConcurrent}`,
    );

    const tick = () => {
      this.runner
        .pollAndSettle(maxConcurrent)
        .catch((err: Error) => {
          this.logger.error('Settlement tick threw unexpectedly', err.stack);
        })
        .finally(() => {
          if (!this.destroyed) {
            this.timer = setTimeout(tick, intervalMs);
          }
        });
    };

    this.timer = setTimeout(tick, intervalMs);
  }

  onModuleDestroy() {
    this.destroyed = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
