import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'argon2';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { setupApp } from '../../src/app.setup';
import { BERKAS_PERSYARATAN, type Role, type StatusKey } from '../../src/common/domain';
import { storageRoot } from '../../src/config/env';
import type { User, Usulan } from '../../src/generated/prisma/client';
import type {
  UserUncheckedCreateInput,
  UsulanUncheckedCreateInput,
} from '../../src/generated/prisma/models';
import { PrismaService } from '../../src/prisma/prisma.service';

export type TestApp = INestApplication<App>;
export type Agent = ReturnType<typeof request.agent>;

export const TEST_PASSWORD = 'rahasia-uji';

/** Real app (same guards, session and pipes); `controllers` adds test-only routes. */
export async function createTestApp(controllers: Type[] = []): Promise<TestApp> {
  const module = await Test.createTestingModule({ imports: [AppModule], controllers }).compile();
  const app = module.createNestApplication<TestApp>({ logger: false });
  await setupApp(app);
  await app.init();
  return app;
}

/** The actors of the permission matrix (PRD 3.2). */
export const ACTORS = {
  pegawai_pusat: { role: 'pegawai', satkerTipe: 'pusat', satkerKode: '0000' },
  pegawai_daerah: {
    role: 'pegawai',
    satkerTipe: 'provinsi',
    satkerKode: '3200',
    provinsiKode: '32',
  },
  pegawai_tanpa_satker: { role: 'pegawai', satkerTipe: null },
  admin_satker: {
    role: 'admin_satker',
    satkerTipe: 'provinsi',
    satkerKode: '3200',
    provinsiKode: '32',
  },
  tim_jf: { role: 'tim_jf', satkerTipe: 'pusat', satkerKode: '0000' },
  super_admin: { role: 'super_admin', satkerTipe: 'pusat', satkerKode: '0000' },
  pimpinan: { role: 'pimpinan', satkerTipe: 'pusat', satkerKode: '0000' },
} as const satisfies Record<string, Partial<User> & { role: Role }>;
export type Actor = keyof typeof ACTORS;

let sequence = 0;
let passwordHash: Promise<string> | undefined;

export async function createUser(
  app: TestApp,
  data: Partial<UserUncheckedCreateInput> = {},
): Promise<User> {
  sequence += 1;
  const nip = String(900000000000000000n + BigInt(sequence));
  return app.get(PrismaService).user.create({
    data: {
      nip,
      name: `Pengguna Uji ${sequence}`,
      email: `uji${sequence}@example.test`,
      satkerTipe: 'pusat',
      passwordHash: await (passwordHash ??= hash(TEST_PASSWORD)),
      ...data,
    },
  });
}

/** A proposal put directly at a status, submitted by its pegawai, with rows for all eight files. */
export async function createUsulan(
  app: TestApp,
  pegawai: User,
  statusKey: StatusKey | null,
  data: Partial<UsulanUncheckedCreateInput> = {},
): Promise<Usulan> {
  return app.get(PrismaService).usulan.create({
    data: {
      userId: pegawai.id,
      submittedById: pegawai.id,
      namaLengkap: pegawai.name,
      nip: pegawai.nip,
      email: pegawai.email,
      jabatanFungsional: 'Statistisi',
      jenisUsulan: 'Inpassing',
      nomorSurat: '001/TEST',
      halSurat: 'Uji',
      satuanKerja: 'BPS RI',
      statusKey,
      berkas: {
        create: Object.keys(BERKAS_PERSYARATAN).map((key) => ({
          jenisPersyaratan: key,
          filePath: `usulan/uji/${key}.pdf`,
          originalName: `${key}.pdf`,
          mime: 'application/pdf',
          size: 14,
        })),
      },
      ...data,
    },
  });
}

/** A small PDF on disk; returns the path as stored in the database. */
export function storeFile(content = '%PDF-1.4 uji'): string {
  const path = `usulan/uji/${randomUUID()}.pdf`;
  mkdirSync(dirname(join(storageRoot(), path)), { recursive: true });
  writeFileSync(join(storageRoot(), path), content);
  return path;
}

/** Like createUsulan, with the eight files really on disk. */
export async function createUsulanWithFiles(...args: Parameters<typeof createUsulan>) {
  const usulan = await createUsulan(...args);
  const prisma = args[0].get(PrismaService);
  for (const { id } of await prisma.usulanBerkas.findMany({ where: { usulanId: usulan.id } })) {
    await prisma.usulanBerkas.update({ where: { id }, data: { filePath: storeFile() } });
  }
  return usulan;
}

/** Every stored file, relative to the storage folder. */
export function storedFiles(): string[] {
  if (!existsSync(storageRoot())) return [];
  return readdirSync(storageRoot(), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(storageRoot().length + 1))
    .map((path) => path.replaceAll('\\', '/'))
    .sort();
}

export function newAgent(app: TestApp): Agent {
  return request.agent(app.getHttpServer());
}

export async function csrf(agent: Agent): Promise<string> {
  const response = await agent.get('/api/auth/csrf').expect(200);
  return (response.body as { csrfToken: string }).csrfToken;
}

/** POST with the CSRF token of the agent's session. */
export async function post(agent: Agent, url: string, body: object = {}) {
  // First the token: a request takes the agent's cookies when it is created
  const token = await csrf(agent);
  return agent.post(url).set('X-CSRF-Token', token).send(body);
}

/** PUT with the CSRF token of the agent's session. */
export async function put(agent: Agent, url: string, body: object = {}) {
  const token = await csrf(agent);
  return agent.put(url).set('X-CSRF-Token', token).send(body);
}

/** PATCH with the CSRF token of the agent's session. */
export async function patch(agent: Agent, url: string, body: object = {}) {
  const token = await csrf(agent);
  return agent.patch(url).set('X-CSRF-Token', token).send(body);
}

/** DELETE with the CSRF token of the agent's session. */
export async function del(agent: Agent, url: string) {
  const token = await csrf(agent);
  return agent.delete(url).set('X-CSRF-Token', token);
}

export interface TestFile {
  name?: string;
  type?: string;
  content?: Buffer | string;
}

/** Multipart POST or PUT with the CSRF token; `files` by multipart field name. */
export async function postForm(
  agent: Agent,
  url: string,
  fields: Record<string, string>,
  files: Record<string, TestFile> = {},
  method: 'post' | 'put' = 'post',
) {
  const token = await csrf(agent);
  const form = agent[method](url).set('X-CSRF-Token', token).field(fields);
  for (const [field, file] of Object.entries(files)) {
    form.attach(field, Buffer.from(file.content ?? '%PDF-1.4 uji'), {
      filename: file.name ?? 'berkas.pdf',
      contentType: file.type ?? 'application/pdf',
    });
  }
  return form;
}

export async function ssoState(agent: Agent): Promise<string> {
  const response = await agent.get('/api/auth/sso/redirect').expect(200);
  const { url } = response.body as { url: string };
  return new URL(url, 'http://localhost').searchParams.get('state')!;
}

/** Full fake SSO flow. */
export async function ssoLogin(agent: Agent, nip: string) {
  const state = await ssoState(agent);
  return agent.get('/api/auth/sso/callback').query({ state, nip });
}

export async function signedIn(app: TestApp, user: User): Promise<Agent> {
  const agent = newAgent(app);
  const response = await ssoLogin(agent, user.nip);
  if (response.status !== 200) throw new Error(`Login failed: ${JSON.stringify(response.body)}`);
  return agent;
}
