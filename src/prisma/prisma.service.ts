import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  // Neon can be asleep: retry a few times instead of crashing on the first try
  async onModuleInit() {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await this.$connect();
        return;
      } catch (err) {
        this.logger.warn(
          `Database connection failed (attempt ${attempt}/3): ${String(err)}`,
        );
        if (attempt === 3) throw err;
        await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
      }
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}