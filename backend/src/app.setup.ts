import type { INestApplication } from '@nestjs/common';
import helmet from 'helmet';
import { PrismaSessionStore } from './auth/prisma-session.store';
import { sessionMiddleware } from './auth/session.middleware';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { createValidationPipe } from './common/validation.pipe';
import { PrismaService } from './prisma/prisma.service';

/** Shared by main.ts and the API tests, so both run the same app. */
export async function setupApp(app: INestApplication): Promise<void> {
  const store = new PrismaSessionStore(app.get(PrismaService));
  await store.deleteExpired();

  app.setGlobalPrefix('api');
  app.use(helmet());
  app.use(sessionMiddleware(store));
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();
}
