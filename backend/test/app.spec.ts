import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Scaffold', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/auth/config answers under the /api prefix', async () => {
    await request(app.getHttpServer())
      .get('/api/auth/config')
      .expect(200)
      .expect({ localEnabled: true });
  });

  it('reads and writes the migrated SQLite test database', async () => {
    const prisma = app.get(PrismaService);
    const expiresAt = new Date('2030-01-01T00:00:00Z');
    await prisma.session.create({ data: { sid: 'scaffold', data: '{}', expiresAt } });

    expect(await prisma.session.findUnique({ where: { sid: 'scaffold' } })).toEqual({
      sid: 'scaffold',
      data: '{}',
      expiresAt,
    });
  });
});
