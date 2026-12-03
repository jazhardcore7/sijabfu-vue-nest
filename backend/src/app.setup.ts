import { INestApplication } from '@nestjs/common';

/** Shared by main.ts and the API tests, so both run the same app. */
export function setupApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
}
