import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { databaseUrl } from '../config/env';
import { PrismaClient } from '../generated/prisma/client';

/** Client for the seed and scripts; the app uses PrismaService. */
export function createPrismaClient(): PrismaClient {
  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: databaseUrl() }) });
}
