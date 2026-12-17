import type { StatusKey } from '../src/common/domain';
import type { Notification, User } from '../src/generated/prisma/client';
import { internalPath, type NotificationItem } from '../src/notifications/notifications.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { UsulanStateMachine } from '../src/usulan/usulan-state-machine';
import {
  ACTORS,
  createTestApp,
  createUser,
  createUsulan,
  newAgent,
  post,
  signedIn,
  type TestApp,
} from './support/app';

const TIDAK_ADA = { message: 'Halaman tidak ditemukan.' };

describe('Notifications', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let machine: UsulanStateMachine;
  let pegawai: User;
  let daerah: User;
  let admin: User;
  let timJf: User;
  let timJf2: User;
  let superAdmin: User;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    machine = app.get(UsulanStateMachine);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await prisma.notification.deleteMany();
    await prisma.user.updateMany({ where: { role: 'tim_jf' }, data: { isActive: false } });
    pegawai = await createUser(app, { ...ACTORS.pegawai_pusat, name: 'Pegawai Notif' });
    daerah = await createUser(app, { ...ACTORS.pegawai_daerah, name: 'Pegawai Daerah' });
    admin = await createUser(app, ACTORS.admin_satker);
    timJf = await createUser(app, { ...ACTORS.tim_jf, name: 'Tim Satu' });
    timJf2 = await createUser(app, ACTORS.tim_jf);
    superAdmin = await createUser(app, ACTORS.super_admin);
  });
  afterEach(() => jest.restoreAllMocks());

  const all = () => prisma.notification.findMany({ orderBy: { id: 'asc' } });
  const of = (user: User) =>
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { id: 'asc' } });
  const recipients = (rows: Notification[]) =>
    rows.map(({ userId }) => userId).sort((a, b) => a - b);
  const bell = async (user: User) => {
    const response = await (await signedIn(app, user)).get('/api/notifications').expect(200);
    return response.body as { data: NotificationItem[]; unread: number };
  };

  describe('FR-NOT-1 events', () => {
    it('FR-NOT-1 submit and resubmit notify each active Tim JF once', async () => {
      const draft = await createUsulan(app, pegawai, null);
      await machine.submit(draft, pegawai);
      const submitted = await all();
      // Not the inactive Tim JF of the earlier tests, and not the Super Admin
      expect(recipients(submitted)).toEqual([timJf.id, timJf2.id]);
      expect(submitted[0]).toMatchObject({
        kategori: 'usulan',
        event: 'submit',
        judul: 'Usulan baru masuk',
        pesan: 'Pegawai Notif (Statistisi) mengirim usulan baru.',
        url: `/verifikasi/${draft.id}`,
        data: JSON.stringify({ usulanId: draft.id }),
        readAt: null,
      });

      await prisma.notification.deleteMany();
      const fix = await createUsulan(app, daerah, 'perbaikan', { submittedById: admin.id });
      await machine.resubmit(fix, admin);
      const resent = await all();
      expect(recipients(resent)).toEqual([timJf.id, timJf2.id]);
      expect(resent[0]).toMatchObject({
        event: 'resubmit',
        judul: 'Usulan dikirim ulang',
        pesan: 'Pegawai Daerah (Statistisi) mengirim ulang usulan setelah perbaikan.',
        url: `/verifikasi/${fix.id}`,
      });
    });

    it('FR-NOT-1 chat notifies the other side, with a shortened text', async () => {
      const owner = await signedIn(app, admin);
      const body = `<b>${'a'.repeat(130)}`;
      expect((await post(owner, '/api/chat', { body })).status).toBe(201);
      const thread = await prisma.chatThread.findUniqueOrThrow({ where: { ownerId: admin.id } });
      const toTeam = await all();
      expect(recipients(toTeam)).toEqual([timJf.id, timJf2.id]);
      expect(toTeam[0]).toMatchObject({
        kategori: 'chat',
        judul: `Pesan baru dari ${admin.name}`,
        pesan: `${body.slice(0, 120)}...`,
        url: `/messenger/${thread.id}`,
      });

      await prisma.notification.deleteMany();
      for (const staff of [timJf, superAdmin]) {
        const agent = await signedIn(app, staff);
        const reply = await post(agent, `/api/messenger/${thread.id}`, { body: 'Halo juga' });
        expect(reply.status).toBe(201);
      }
      const toOwner = await all();
      expect(recipients(toOwner)).toEqual([admin.id, admin.id]);
      expect(toOwner[0]).toMatchObject({
        judul: 'Pesan baru dari Tim Satu',
        pesan: 'Halo juga',
        url: '/chat',
      });
    });

    it('FR-NOT-1 a refused transition creates none', async () => {
      const usulan = await createUsulan(app, pegawai, 'disetujui');
      await expect(machine.decide(usulan, timJf, 'ms')).rejects.toThrow();
      expect(await all()).toEqual([]);
    });

    it('FR-NOT-1 a failing notifier undoes neither the status change nor the message', async () => {
      const usulan = await createUsulan(app, pegawai, 'verifikasi');
      const agent = await signedIn(app, pegawai);
      const failing = jest
        .spyOn(prisma.notification, 'createMany')
        .mockRejectedValue(new Error('notifications down'));

      expect((await machine.decide(usulan, timJf, 'ms')).statusKey).toBe('disetujui');
      expect((await post(agent, '/api/chat', { body: 'Tetap tersimpan' })).status).toBe(201);

      expect(failing).toHaveBeenCalledTimes(2);
      expect(await prisma.usulanStatusLog.count({ where: { usulanId: usulan.id } })).toBe(1);
      expect(await prisma.chatMessage.count({ where: { senderId: pegawai.id } })).toBe(1);
      expect(await all()).toEqual([]);
    });
  });

  describe('FR-SATKER-16 status changes', () => {
    it('FR-SATKER-16 notify the pegawai once each when they submitted it themselves', async () => {
      let usulan = await createUsulan(app, pegawai, 'verifikasi');
      usulan = await machine.decide(usulan, timJf, 'tms', 'Perbaiki SKP');
      usulan = await machine.resubmit(usulan, pegawai);
      usulan = await machine.decide(usulan, timJf, 'ms');
      usulan = await machine.issueSurat(usulan, timJf, 'usulan/s.pdf');
      usulan = await machine.complete(usulan, timJf, 'usulan/c.pdf');
      await machine.rollback(usulan, superAdmin, 'ditetapkan', 'Sertifikat salah');

      const status = (await all()).filter(({ kategori }) => kategori === 'status');
      expect(status.map(({ userId }) => userId)).toEqual(Array(5).fill(pegawai.id));
      expect(status.map(({ judul, pesan, url }) => [judul, pesan, url])).toEqual([
        [
          'Usulan perlu perbaikan (TMS)',
          'Berkas usulan Anda dinyatakan TMS. Silakan perbaiki dan kirim ulang. Catatan: Perbaiki SKP',
          `/pengajuan/${usulan.id}`,
        ],
        [
          'Usulan disetujui (MS)',
          'Berkas usulan Anda dinyatakan Memenuhi Syarat.',
          `/pelacakan-status/${usulan.id}`,
        ],
        [
          'Surat usulan telah terbit',
          'Surat usulan UKOM Anda dapat diunduh di Pelacakan Status.',
          `/pelacakan-status/${usulan.id}`,
        ],
        [
          'Sertifikat UKOM telah diunggah',
          'Sertifikat UKOM Anda dapat diunduh di Pelacakan Status.',
          `/pelacakan-status/${usulan.id}`,
        ],
        [
          'Status usulan diubah',
          'Status usulan Anda dikembalikan ke Ditetapkan. Catatan: Sertifikat salah',
          `/pelacakan-status/${usulan.id}`,
        ],
      ]);
    });

    it('FR-SATKER-16 notify the Admin Satker and the pegawai once each, with their own links', async () => {
      let usulan = await createUsulan(app, daerah, 'verifikasi', { submittedById: admin.id });
      const last = async (user: User) => {
        const { judul, pesan, url } = (await of(user)).at(-1)!;
        return [judul, pesan, url];
      };

      usulan = await machine.decide(usulan, timJf, 'tms', 'Perbaiki SKP');
      expect(recipients(await all())).toEqual([daerah.id, admin.id]);
      expect(await last(admin)).toEqual([
        'Usulan perlu perbaikan (TMS)',
        'Berkas usulan Pegawai Daerah dinyatakan TMS. Silakan perbaiki dan kirim ulang. Catatan: Perbaiki SKP',
        `/satker/pengajuan/${usulan.id}`,
      ]);
      expect(await last(daerah)).toEqual([
        'Usulan perlu perbaikan (TMS)',
        'Berkas usulan Anda dinyatakan TMS. Admin Satuan Kerja akan memperbaiki dan mengirim ulang. Catatan: Perbaiki SKP',
        `/pelacakan-status/${usulan.id}`,
      ]);
      // Each link opens for its recipient
      const [adminAgent, daerahAgent] = [await signedIn(app, admin), await signedIn(app, daerah)];
      await adminAgent.get(`/api/satker/usulan/${usulan.id}`).expect(200);
      await daerahAgent.get(`/api/pelacakan/${usulan.id}`).expect(200);

      usulan = await machine.resubmit(usulan, admin);
      usulan = await machine.decide(usulan, timJf, 'ms');
      const tracker = `/satker/pelacakan/${usulan.id}`;
      expect(await last(admin)).toEqual([
        'Usulan disetujui (MS)',
        'Berkas usulan Pegawai Daerah dinyatakan Memenuhi Syarat.',
        tracker,
      ]);
      usulan = await machine.issueSurat(usulan, timJf, 'usulan/s.pdf');
      expect(await last(admin)).toEqual([
        'Surat usulan telah terbit',
        'Surat usulan UKOM Pegawai Daerah dapat diunduh di Pelacakan Status.',
        tracker,
      ]);
      await machine.complete(usulan, timJf, 'usulan/c.pdf');
      expect(await last(admin)).toEqual([
        'Sertifikat UKOM telah diunggah',
        'Sertifikat UKOM Pegawai Daerah dapat diunduh di Pelacakan Status.',
        tracker,
      ]);
      expect([(await of(admin)).length, (await of(daerah)).length]).toEqual([4, 4]);
    });

    it('FR-SATKER-16 link a rollback to perbaikan to where the submitter fixes it', async () => {
      const own = await createUsulan(app, pegawai, 'disetujui');
      const byAdmin = await createUsulan(app, daerah, 'disetujui', { submittedById: admin.id });
      for (const usulan of [own, byAdmin]) {
        await machine.rollback(usulan, superAdmin, 'perbaikan', 'Berkas salah');
      }
      const [first] = await of(pegawai);
      expect(first.pesan).toBe(
        'Status usulan Anda dikembalikan ke Perbaikan. Catatan: Berkas salah',
      );
      // Straight to the proposal: a pegawai may have many
      expect(first.url).toBe(`/pengajuan/${own.id}`);
      expect((await of(admin))[0].url).toBe(`/satker/pengajuan/${byAdmin.id}`);
      expect((await of(daerah))[0].url).toBe(`/pelacakan-status/${byAdmin.id}`);
    });
  });

  describe('FR-NOT-1 bell', () => {
    const notify = (user: User, count = 1, url = '/pelacakan-status') =>
      prisma.notification.createMany({
        data: Array.from({ length: count }, (_, i) => ({
          userId: user.id,
          kategori: 'status',
          event: 'decide',
          judul: `Judul ${i + 1}`,
          pesan: 'Pesan',
          url,
          data: '{}',
        })),
      });

    it('FR-NOT-1 gives the unread count and only the 10 latest of the user', async () => {
      await notify(pegawai, 12);
      await notify(daerah);
      const { data, unread } = await bell(pegawai);
      expect(unread).toBe(12);
      expect(data.map(({ judul }) => judul)).toEqual(
        Array.from({ length: 10 }, (_, i) => `Judul ${12 - i}`),
      );
      expect(data[0]).toEqual({
        id: expect.any(Number) as number,
        judul: 'Judul 12',
        pesan: 'Pesan',
        url: '/pelacakan-status',
        read: false,
        createdAt: expect.any(String) as string,
      });
      expect((await bell(daerah)).unread).toBe(1);
    });

    it('FR-NOT-1 opening one marks only that one read and gives its path', async () => {
      await notify(pegawai, 2);
      const [first] = await of(pegawai);
      const agent = await signedIn(app, pegawai);
      const response = await post(agent, `/api/notifications/${first.id}/read`);
      expect([response.status, response.body]).toEqual([200, { url: '/pelacakan-status' }]);

      const opened = (await of(pegawai))[0].readAt;
      expect(opened).not.toBeNull();
      expect((await bell(pegawai)).unread).toBe(1);
      // The first time counts
      await post(agent, `/api/notifications/${first.id}/read`);
      expect((await of(pegawai))[0].readAt).toEqual(opened);
    });

    it('FR-NOT-1 nobody reaches the notification of someone else', async () => {
      await notify(pegawai);
      const [{ id }] = await of(pegawai);
      for (const other of [daerah, admin, timJf, superAdmin]) {
        const agent = await signedIn(app, other);
        const response = await post(agent, `/api/notifications/${id}/read`);
        expect([response.status, response.body]).toEqual([404, TIDAK_ADA]);
        expect((await post(agent, '/api/notifications/read-all')).status).toBe(200);
      }
      expect((await post(newAgent(app), `/api/notifications/${id}/read`)).status).toBe(401);
      expect((await of(pegawai))[0].readAt).toBeNull();
    });

    it('FR-NOT-1 marks everything read', async () => {
      await notify(pegawai, 3);
      await notify(daerah);
      const response = await post(await signedIn(app, pegawai), '/api/notifications/read-all');
      expect(response.body).toEqual({ message: 'Semua notifikasi ditandai dibaca.' });
      expect(await bell(pegawai)).toMatchObject({ unread: 0, data: { length: 3 } });
      expect((await bell(daerah)).unread).toBe(1);
    });

    it('FR-NOT-1 leads to internal paths only', async () => {
      await notify(pegawai, 1, 'https://evil.test/x');
      const { data } = await bell(pegawai);
      expect(data[0].url).toBe('/dashboard');
      const agent = await signedIn(app, pegawai);
      const response = await post(agent, `/api/notifications/${data[0].id}/read`);
      expect(response.body).toEqual({ url: '/dashboard' });

      for (const url of ['//evil.test', '/\\evil.test', '/a\\b', 'javascript:alert(1)', '']) {
        expect(internalPath(url)).toBe('/dashboard');
      }
      for (const url of ['/messenger/3', '/satker/pengajuan/7']) {
        expect(internalPath(url)).toBe(url);
      }
    });
  });

  it('FR-NOT-1 full HTTP path: the decision of the team reaches the bell of the pegawai', async () => {
    const usulan = await createUsulan(app, pegawai, 'verifikasi' satisfies StatusKey);
    const staff = await signedIn(app, timJf);
    const response = await post(staff, `/api/verifikasi/${usulan.id}/keputusan`, { hasil: 'ms' });
    expect(response.status).toBeLessThan(300);
    expect(await bell(pegawai)).toMatchObject({
      unread: 1,
      data: [{ judul: 'Usulan disetujui (MS)' }],
    });
    expect((await bell(timJf)).unread).toBe(0);
  });
});
