import type { StatusKey } from '../src/common/domain';
import type { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import type { TrackerDetail } from '../src/usulan/usulan-tracker.service';
import { UsulanStateMachine } from '../src/usulan/usulan-state-machine';
import {
  ACTORS,
  createTestApp,
  createUser,
  createUsulan,
  newAgent,
  signedIn,
  type Agent,
  type TestApp,
} from './support/app';

interface PelacakanList {
  data: { id: number; statusKey: string; progress: number; diajukanSendiri: boolean }[];
  draf: number;
  canSubmit: boolean;
}
interface PelacakanDetail {
  detail: TrackerDetail;
  canFix: boolean;
}

describe('Pelacakan Status (PRD 5.4)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let pegawai: User;
  let agent: Agent;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    pegawai = await createUser(app);
    agent = await signedIn(app, pegawai);
  });

  const list = async (as = agent) =>
    (await as.get('/api/pelacakan').expect(200)).body as PelacakanList;
  const show = async (id: number, as = agent) =>
    (await as.get(`/api/pelacakan/${id}`).expect(200)).body as PelacakanDetail;
  /** The tracker of the newest sent proposal, opened from the list. */
  const detail = async (as = agent) => {
    const [first] = (await list(as)).data;
    if (!first) throw new Error('No proposal listed');
    return (await show(first.id, as)).detail;
  };

  it.each<[StatusKey, string, number, string[]]>([
    ['verifikasi', 'Verifikasi', 0, ['active', 'pending', 'pending', 'pending']],
    ['perbaikan', 'Perbaikan', 0, ['perbaikan', 'pending', 'pending', 'pending']],
    ['disetujui', 'Disetujui (MS)', 25, ['done', 'active', 'pending', 'pending']],
    ['ditetapkan', 'Ditetapkan', 50, ['done', 'done', 'active', 'pending']],
    ['selesai', 'Selesai', 100, ['done', 'done', 'done', 'done']],
  ])(
    'FR-PS-1, FR-PS-4, FR-PS-5 tracker, progress and documents at %s',
    async (status, label, progress, states) => {
      await createUsulan(app, pegawai, status, {
        suratUsulanPath: 'usulan/s.pdf',
        sertifikatPath: 'usulan/c.pdf',
        hasilUkom: 'Kompeten',
        catatan: 'Catatan tim',
      });
      const shown = await detail();
      expect(shown.usulan).toMatchObject({
        statusKey: status,
        statusLabel: label,
        catatan: 'Catatan tim',
      });
      expect(shown.progress).toBe(progress);
      expect(shown.stages.map((stage) => stage.label)).toEqual([
        'Verifikasi (Perbaikan)',
        'Disetujui (MS/TMS)',
        'Ditetapkan',
        'Selesai',
      ]);
      expect(shown.stages.map((stage) => stage.state)).toEqual(states);

      const suratOpen = status === 'ditetapkan' || status === 'selesai';
      expect(shown.surat).toEqual(suratOpen ? { uploaded: true } : null);
      expect(shown.sertifikat).toEqual(
        status === 'selesai' ? { uploaded: true, hasilUkom: 'Kompeten' } : null,
      );
      expect(JSON.stringify(shown)).not.toContain('usulan/s.pdf');
    },
  );

  it('FR-PS-1 lists every transition with date, actor role and catatan', async () => {
    const timJf = await createUser(app, ACTORS.tim_jf);
    const machine = app.get(UsulanStateMachine);
    let usulan = await createUsulan(app, pegawai, null);
    usulan = await machine.submit(usulan, pegawai);
    usulan = await machine.decide(usulan, timJf, 'tms', 'Perbaiki SKP');
    await machine.resubmit(usulan, pegawai);

    const { logs } = await detail();
    expect(logs.map(({ from, to, actorRole, catatan }) => [from, to, actorRole, catatan])).toEqual([
      [null, 'Verifikasi', 'Pegawai', null],
      ['Verifikasi', 'Perbaikan', 'Tim Pembinaan JF', 'Perbaiki SKP'],
      ['Perbaikan', 'Verifikasi', 'Pegawai', null],
    ]);
    for (const log of logs) {
      expect(Math.abs(Date.now() - new Date(log.createdAt).getTime())).toBeLessThan(60_000);
    }
    // The pegawai sees the role of the verifier, not the name
    expect(JSON.stringify(logs)).not.toContain(timJf.name);
  });

  it('FR-PS-1 lists every sent proposal, newest sent first, without drafts', async () => {
    const admin = await createUser(app, ACTORS.admin_satker);
    const lama = await createUsulan(app, pegawai, 'selesai', {
      submittedAt: new Date('2026-01-05T00:00:00Z'),
    });
    const baru = await createUsulan(app, pegawai, 'verifikasi', {
      jenisUsulan: 'Konsultasi JF',
      submittedAt: new Date('2026-06-05T00:00:00Z'),
    });
    const olehAdmin = await createUsulan(app, pegawai, 'disetujui', {
      submittedById: admin.id,
      jabatanFungsional: 'Perencana',
      submittedAt: new Date('2026-03-05T00:00:00Z'),
    });
    await createUsulan(app, pegawai, null, { nomorSurat: 'DRAF' });

    const { data, draf, canSubmit } = await list();
    expect(
      data.map(({ id, statusKey, progress, diajukanSendiri }) => [
        id,
        statusKey,
        progress,
        diajukanSendiri,
      ]),
    ).toEqual([
      [baru.id, 'verifikasi', 0, true],
      [olehAdmin.id, 'disetujui', 25, false],
      [lama.id, 'selesai', 100, true],
    ]);
    expect([draf, canSubmit]).toEqual([1, true]);
    expect((await show(olehAdmin.id)).detail.usulan.nomorSurat).toBe(olehAdmin.nomorSurat);
  });

  it("FR-PS-1 gives 404 for a draft and for another pegawai's proposal", async () => {
    const draft = await createUsulan(app, pegawai, null);
    const other = await createUsulan(app, await createUser(app), 'verifikasi');
    for (const id of [draft.id, other.id, 99999]) {
      expect((await agent.get(`/api/pelacakan/${id}`)).status).toBe(404);
    }
  });

  it('FR-PS-2, FR-PS-3 gives catatan, flagged files and the TMS or MS result', async () => {
    const { id } = await createUsulan(app, pegawai, 'perbaikan', {
      catatan: 'Berkas belum lengkap',
      hasilVerifikasi: 'tms',
    });
    await prisma.usulanBerkas.updateMany({
      where: { usulanId: id, jenisPersyaratan: 'dupak' },
      data: { pemeriksaan: 'perlu_perbaikan', catatan: 'DUPAK kedaluwarsa' },
    });
    const shown = await detail();
    expect(shown.usulan).toMatchObject({
      catatan: 'Berkas belum lengkap',
      hasilVerifikasi: 'tms',
      diajukanOleh: 'Mandiri',
    });
    expect(shown.flaggedBerkas).toEqual([
      { label: 'DUPAK / Bukti Capaian Angka Kredit Terakhir', catatan: 'DUPAK kedaluwarsa' },
    ]);
    expect((await show(id)).canFix).toBe(true);

    await prisma.usulan.update({
      where: { id },
      data: { statusKey: 'disetujui', hasilVerifikasi: 'ms' },
    });
    expect((await detail()).usulan.hasilVerifikasi).toBe('ms');
  });

  it('FR-PS-4, FR-PS-5 says when a document is not uploaded', async () => {
    await createUsulan(app, pegawai, 'selesai');
    expect(await detail()).toMatchObject({
      surat: { uploaded: false },
      sertifikat: { uploaded: false, hasilUkom: null },
    });
  });

  it('FR-SATKER-13 is read-only for a Pegawai Daerah and names the Admin Satker', async () => {
    const admin = await createUser(app, { ...ACTORS.admin_satker, name: 'Admin Jabar Uji' });
    const daerah = await createUser(app, ACTORS.pegawai_daerah);
    const { id } = await createUsulan(app, daerah, 'perbaikan', {
      submittedById: admin.id,
      catatan: 'SKP buram',
    });

    const shown = await show(id, await signedIn(app, daerah));
    expect(shown.canFix).toBe(false);
    expect(shown.detail.usulan).toMatchObject({
      diajukanOleh: 'Admin Jabar Uji (Admin Satuan Kerja Provinsi)',
      catatan: 'SKP buram',
    });
  });

  it('PRD 5.4 tells the empty states apart, and hides the draft of an Admin Satker', async () => {
    expect(await list()).toEqual({ data: [], draf: 0, canSubmit: true });
    await createUsulan(app, pegawai, null);
    expect(await list()).toEqual({ data: [], draf: 1, canSubmit: true });

    const admin = await createUser(app, ACTORS.admin_satker);
    const daerah = await createUser(app, ACTORS.pegawai_daerah);
    const daerahAgent = await signedIn(app, daerah);
    expect(await list(daerahAgent)).toEqual({ data: [], draf: 0, canSubmit: false });
    await createUsulan(app, daerah, null, { submittedById: admin.id });
    expect(await list(daerahAgent)).toEqual({ data: [], draf: 0, canSubmit: false });
  });

  it('PRD 3.2 is open to every pegawai and closed to the other roles', async () => {
    await newAgent(app).get('/api/pelacakan').expect(401);
    for (const [actor, status] of [
      ['pegawai_tanpa_satker', 200],
      ['admin_satker', 403],
      ['tim_jf', 403],
      ['super_admin', 403],
    ] as const) {
      const user = await signedIn(app, await createUser(app, ACTORS[actor]));
      expect([actor, (await user.get('/api/pelacakan')).status]).toEqual([actor, status]);
    }
  });
});
