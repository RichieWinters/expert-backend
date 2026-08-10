import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '../../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '../config/env';

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly client: PrismaClient;

  constructor() {
    const adapter = new PrismaPg({
      connectionString: env.DATABASE_URL,
    });
    this.client = new PrismaClient({ adapter });
  }

  get user() {
    return this.client.user;
  }

  get emailOtp() {
    return this.client.emailOtp;
  }

  get bet() {
    return this.client.bet;
  }

  get $transaction() {
    return this.client.$transaction.bind(
      this.client,
    ) as PrismaClient['$transaction'];
  }

  async onModuleInit() {
    await this.client.$connect();
  }

  async onModuleDestroy() {
    await this.client.$disconnect();
  }
}
