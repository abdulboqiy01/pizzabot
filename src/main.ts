import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './api/app.module';
import { config } from './config';

async function main() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useStaticAssets(join(process.cwd(), 'public'));
  await app.listen(config.PORT);
  console.log(`Server ${config.PORT}-portda ishlayapti`);
}

void main();
