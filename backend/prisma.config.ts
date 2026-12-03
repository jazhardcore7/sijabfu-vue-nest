import { defineConfig } from 'prisma/config';
import { databaseUrl, loadEnv } from './src/config/env';

loadEnv();

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: databaseUrl() },
});
