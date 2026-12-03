import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

// Same depth from src/config and dist/config
export const BACKEND_ROOT = resolve(__dirname, '../..');

/** Loads backend/.env when present. Variables already set in the process win. */
export function loadEnv(): void {
  const file = join(BACKEND_ROOT, '.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

/** Absolute SQLite URL, so the Prisma CLI and the app open the same file from any folder. */
export function databaseUrl(): string {
  const file = (process.env.DATABASE_URL || 'file:./dev.db').replace(/^file:/, '');
  return `file:${isAbsolute(file) ? file : resolve(BACKEND_ROOT, file)}`;
}

/** FR-AUTH-3: NIP and password login, on by default except in production. */
export function authLocalEnabled(): boolean {
  const value = process.env.AUTH_LOCAL_ENABLED;
  if (value === undefined || value === '') return process.env.NODE_ENV !== 'production';
  return value.toLowerCase() === 'true' || value === '1';
}
