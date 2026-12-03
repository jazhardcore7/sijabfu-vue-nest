import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { setupApp } from './app.setup';
import { loadEnv } from './config/env';

async function bootstrap(): Promise<void> {
  loadEnv();
  const app = await NestFactory.create(AppModule);
  await setupApp(app);
  // Local prototype: reachable from this machine only
  await app.listen(3000, '127.0.0.1');
}

void bootstrap();
