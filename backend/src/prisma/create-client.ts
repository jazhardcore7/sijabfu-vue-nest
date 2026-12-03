import { PrismaClient } from '../generated/prisma/client';
import { sqliteAdapter } from './sqlite-adapter';

/** Client for the seed and scripts; the app uses PrismaService. */
export function createPrismaClient(): PrismaClient {
  return new PrismaClient({ adapter: sqliteAdapter() });
}
