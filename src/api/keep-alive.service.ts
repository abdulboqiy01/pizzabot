import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { config } from '../config';

const TEN_MINUTES_MS = 10 * 60 * 1000;

@Injectable()
export class KeepAliveService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KeepAliveService.name);
  private timer: NodeJS.Timeout | null = null;

  onModuleInit() {
    if (!config.WEBAPP_URL.startsWith('https://')) {
      return;
    }

    const pingUrl = `${config.WEBAPP_URL}/`;
    this.logger.log(`Keep-alive enabled: pinging ${pingUrl} every 10 minutes`);

    this.timer = setInterval(() => {
      void this.ping(pingUrl);
    }, TEN_MINUTES_MS);
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async ping(url: string) {
    try {
      const res = await fetch(url, { method: 'GET' });
      this.logger.debug(`Keep-alive ping ${url} -> ${res.status}`);
    } catch (e) {
      this.logger.warn(`Keep-alive ping failed: ${(e as Error).message}`);
    }
  }
}
