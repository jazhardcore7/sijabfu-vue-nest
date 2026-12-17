import type { StatusKey } from '../src/common/domain';
import type { User, Usulan } from '../src/generated/prisma/client';
import { NotificationDispatcher } from '../src/notifications/notification-dispatcher';
import { UsulanNotifier } from '../src/notifications/usulan-notifier';
import { PrismaService } from '../src/prisma/prisma.service';
import { UsulanStateMachine } from '../src/usulan/usulan-state-machine';
import {
  ACTORS,
  createTestApp,
  createUser,
  createUsulan,
  type Actor,
  type TestApp,
} from './support/app';

type Status = StatusKey | null;
const STATUSES: Status[] = [null, 'verifikasi', 'perbaikan', 'disetujui', 'ditetapkan', 'selesai'];

const ACTIONS = [
  'submit',
  'decide ms',
  'decide tms',
  'resubmit',
  'issueSurat',
  'complete',
] as const;
type Action = (typeof ACTIONS)[number];

/** The forward part of the PRD 4 table. Every other combination is refused. */
const ALLOWED: Record<Action, [from: Status, to: StatusKey]> = {
  submit: [null, 'verifikasi'],
  'decide ms': ['verifikasi', 'disetujui'],
  'decide tms': ['verifikasi', 'perbaikan'],
  resubmit: ['perbaikan', 'verifikasi'],
  issueSurat: ['disetujui', 'ditetapkan'],
  complete: ['ditetapkan', 'selesai'],
};

/** Every rollback PRD 4 allows. Every other pair is refused. */
const ROLLBACKS: Record<StatusKey, StatusKey[]> = {
  verifikasi: [],
  perbaikan: [],
  disetujui: ['verifikasi', 'perbaikan'],
  ditetapkan: ['verifikasi', 'perbaikan', 'disetujui'],
  selesai: ['verifikasi', 'perbaikan', 'disetujui', 'ditetapkan'],
};

describe('UsulanStateMachine (PRD 4)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let machine: UsulanStateMachine;
  let notify: jest.SpiedFunction<UsulanNotifier['usulanTransition']>;
  let users: Record<Actor, User>;
  let pegawai: User;
  let timJf: User;
  let superAdmin: User;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    machine = app.get(UsulanStateMachine);
    notify = jest.spyOn(app.get(UsulanNotifier), 'usulanTransition');
  });
  beforeEach(async () => {
    users = {} as Record<Actor, User>;
    for (const actor of Object.keys(ACTORS) as Actor[]) {
      users[actor] = await createUser(app, ACTORS[actor]);
    }
    pegawai = users.pegawai_pusat;
    timJf = users.tim_jf;
    superAdmin = users.super_admin;
    notify.mockReset().mockResolvedValue();
  });
  afterAll(async () => {
    await app.close();
  });

  function run(action: Action, usulan: Usulan, actor: User): Promise<Usulan> {
    switch (action) {
      case 'submit':
        return machine.submit(usulan, actor);
      case 'decide ms':
        return machine.decide(usulan, actor, 'ms');
      case 'decide tms':
        return machine.decide(usulan, actor, 'tms', 'Perbaiki SKP');
      case 'resubmit':
        return machine.resubmit(usulan, actor);
      case 'issueSurat':
        return machine.issueSurat(usulan, actor, 'usulan/surat.pdf');
      case 'complete':
        return machine.complete(usulan, actor, 'usulan/sertifikat.pdf', 'Lulus');
    }
  }

  const actorFor = (action: Action) =>
    action === 'submit' || action === 'resubmit' ? pegawai : timJf;
  const fresh = (usulan: Usulan) => prisma.usulan.findUniqueOrThrow({ where: { id: usulan.id } });
  const logs = (usulan: Usulan) =>
    prisma.usulanStatusLog.findMany({ where: { usulanId: usulan.id }, orderBy: { id: 'asc' } });

  /** Refused with this HTTP status; row, log and notifications are untouched. */
  async function expectRefused(
    usulan: Usulan,
    status: 403 | 422,
    attempt: () => Promise<unknown>,
    message = '',
  ): Promise<void> {
    const before = await fresh(usulan);
    const error: unknown = await attempt().then(
      () => 'not refused',
      (e: unknown) => e,
    );
    expect(error).toMatchObject({ status, message: expect.stringContaining(message) as string });
    expect(await fresh(usulan)).toEqual(before);
    expect(await logs(usulan)).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  }

  async function expectLogged(
    usulan: Usulan,
    log: { actorId: number; fromStatus: Status; toStatus: string; catatan: string | null },
  ): Promise<void> {
    const rows = await logs(usulan);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject(log);
    expect(rows[0].createdAt).toBeInstanceOf(Date);
  }

  describe('FR-MON-2 status and action', () => {
    const cases = ACTIONS.flatMap((action) =>
      STATUSES.map((from): [Action, Status] => [action, from]),
    );
    const isAllowed = ([action, from]: [Action, Status]) => ALLOWED[action][0] === from;

    it.each(cases.filter(isAllowed))(
      'FR-MON-3 %s from %s is allowed and logged',
      async (action, from) => {
        const usulan = await createUsulan(app, pegawai, from);
        const actor = actorFor(action);
        const result = await run(action, usulan, actor);

        const to = ALLOWED[action][1];
        expect(result.statusKey).toBe(to);
        expect(result).toEqual(await fresh(usulan));
        await expectLogged(usulan, {
          actorId: actor.id,
          fromStatus: from,
          toStatus: to,
          catatan: action === 'decide tms' ? 'Perbaiki SKP' : null,
        });
      },
    );

    it.each(cases.filter((c) => !isAllowed(c)))('%s from %s gets 422', async (action, from) => {
      const usulan = await createUsulan(app, pegawai, from);
      await expectRefused(
        usulan,
        422,
        () => run(action, usulan, actorFor(action)),
        `Perubahan status dari "${from ?? 'baru'}" ke "${ALLOWED[action][1]}" tidak diizinkan.`,
      );
    });
  });

  describe('FR-MON-5 rollback', () => {
    const targets = [...STATUSES.filter((s) => s !== null), '', 'tidak_ada', 'toString'];
    const pairs = STATUSES.flatMap((from) => targets.map((to): [Status, string] => [from, to]));
    const isAllowed = ([from, to]: [Status, string]) =>
      from !== null && (ROLLBACKS[from] as string[]).includes(to);

    it.each(pairs.filter(isAllowed))(
      '%s to %s is allowed, changes only statusKey and logs the reason',
      async (from, to) => {
        const usulan = await createUsulan(app, pegawai, from, {
          hasilVerifikasi: 'ms',
          catatan: 'Catatan lama',
          verifiedById: timJf.id,
          verifiedAt: new Date('2026-01-01'),
          submittedAt: new Date('2026-01-01'),
          suratUsulanPath: 'usulan/surat.pdf',
          sertifikatPath: 'usulan/sertifikat.pdf',
          hasilUkom: 'Lulus',
        });

        const result = await machine.rollback(usulan, superAdmin, to, ' Salah nomor ');

        expect(result).toEqual({ ...usulan, statusKey: to, updatedAt: result.updatedAt });
        expect(await fresh(usulan)).toEqual(result);
        await expectLogged(usulan, {
          actorId: superAdmin.id,
          fromStatus: from,
          toStatus: to,
          catatan: 'Salah nomor',
        });
      },
    );

    it.each(pairs.filter((p) => !isAllowed(p)))('%s to "%s" gets 422', async (from, to) => {
      const usulan = await createUsulan(app, pegawai, from);
      await expectRefused(
        usulan,
        422,
        () => machine.rollback(usulan, superAdmin, to, 'Alasan'),
        'Rollback hanya boleh ke status sebelumnya.',
      );
    });

    it.each([null, '', '   '])('needs a reason (%j)', async (reason) => {
      const usulan = await createUsulan(app, pegawai, 'selesai');
      await expectRefused(
        usulan,
        422,
        () => machine.rollback(usulan, superAdmin, 'ditetapkan', reason),
        'Alasan rollback wajib diisi.',
      );
    });

    it.each(STATUSES.filter((s) => s !== 'selesai'))(
      // A pegawai may have many proposals at once (FR-PU-6), so this is no longer refused
      'from selesai is allowed although a newer proposal is active (%s)',
      async (newer) => {
        const usulan = await createUsulan(app, pegawai, 'selesai');
        await createUsulan(app, pegawai, newer, { submittedById: users.admin_satker.id });
        const result = await machine.rollback(usulan, superAdmin, 'ditetapkan', 'Alasan');
        expect(result.statusKey).toBe('ditetapkan');
      },
    );

    it('from selesai ignores a newer selesai proposal and those of other pegawai', async () => {
      const usulan = await createUsulan(app, pegawai, 'selesai');
      await createUsulan(app, pegawai, 'selesai');
      await createUsulan(app, users.pegawai_daerah, 'verifikasi', { submittedById: pegawai.id });

      const result = await machine.rollback(usulan, superAdmin, 'ditetapkan', 'Alasan');
      expect(result.statusKey).toBe('ditetapkan');
    });
  });

  describe('actors', () => {
    const everyActor = Object.keys(ACTORS) as Actor[];
    const staffActions: Action[] = ['decide ms', 'decide tms', 'issueSurat', 'complete'];

    it.each(
      staffActions.flatMap((action) => everyActor.map((actor): [Action, Actor] => [action, actor])),
    )('%s by %s: staff only', async (action, actor) => {
      // Own proposal for every actor, so that ownership never gives staff rights
      const usulan = await createUsulan(app, users[actor], ALLOWED[action][0]);
      const attempt = () => run(action, usulan, users[actor]);
      if (actor === 'tim_jf' || actor === 'super_admin') {
        expect((await attempt()).statusKey).toBe(ALLOWED[action][1]);
      } else {
        await expectRefused(usulan, 403, attempt, 'Hanya Tim Pembinaan JF atau Super Admin');
      }
    });

    it.each(everyActor)('FR-MON-5 rollback by %s: Super Admin only', async (actor) => {
      const usulan = await createUsulan(app, users[actor], 'ditetapkan');
      const attempt = () => machine.rollback(usulan, users[actor], 'disetujui', 'Alasan');
      if (actor === 'super_admin') {
        expect((await attempt()).statusKey).toBe('disetujui');
      } else {
        await expectRefused(usulan, 403, attempt, 'Hanya Super Admin');
      }
    });

    describe.each(['submit', 'resubmit'] as const)('%s', (action) => {
      const [from, to] = ALLOWED[action];
      const message = 'Hanya pengaju usulan yang dapat melakukan tindakan ini.';

      it.each<Actor>(['pegawai_pusat', 'pegawai_daerah', 'pegawai_tanpa_satker'])(
        'by %s for their own proposal',
        async (actor) => {
          const usulan = await createUsulan(app, users[actor], from);
          expect((await run(action, usulan, users[actor])).statusKey).toBe(to);
        },
      );

      it('FR-SATKER-11 by the submitting Admin Satker only', async () => {
        const admin = users.admin_satker;
        const otherAdmin = await createUser(app, ACTORS.admin_satker);
        const usulan = await createUsulan(app, users.pegawai_daerah, from, {
          submittedById: admin.id,
        });
        for (const actor of [otherAdmin, users.pegawai_daerah, timJf, superAdmin]) {
          await expectRefused(usulan, 403, () => run(action, usulan, actor), message);
        }
        expect((await run(action, usulan, admin)).statusKey).toBe(to);
      });

      it('not by others when the pegawai submitted', async () => {
        const usulan = await createUsulan(app, pegawai, from);
        const otherPegawai = await createUser(app, ACTORS.pegawai_pusat);
        for (const actor of [otherPegawai, users.admin_satker, timJf, superAdmin]) {
          await expectRefused(usulan, 403, () => run(action, usulan, actor), message);
        }
      });

      it.each<Actor>(['tim_jf', 'super_admin'])(
        'FR-RBAC-3 not by %s, even as submitter and owner',
        async (actor) => {
          const usulan = await createUsulan(app, users[actor], from);
          await expectRefused(usulan, 403, () => run(action, usulan, users[actor]), message);
        },
      );

      it('not by a pegawai who submitted for someone else', async () => {
        const usulan = await createUsulan(app, users.pegawai_daerah, from, {
          submittedById: pegawai.id,
        });
        await expectRefused(usulan, 403, () => run(action, usulan, pegawai), message);
      });
    });

    it('gives a wrong actor 403 even when the transition is not allowed either', async () => {
      const usulan = await createUsulan(app, pegawai, 'selesai');
      await expectRefused(usulan, 403, () => machine.submit(usulan, timJf));
      await expectRefused(usulan, 403, () => machine.decide(usulan, pegawai, 'salah'));
      await expectRefused(usulan, 403, () => machine.issueSurat(usulan, pegawai, null));
      await expectRefused(usulan, 403, () => machine.rollback(usulan, timJf, 'salah', null));
    });
  });

  describe('requirements', () => {
    it.each(['submit', 'resubmit'] as const)(
      'FR-PU-4 %s needs all eight files and names the missing ones',
      async (action) => {
        const usulan = await createUsulan(app, pegawai, ALLOWED[action][0]);
        await prisma.usulanBerkas.deleteMany({
          where: { usulanId: usulan.id, jenisPersyaratan: { in: ['ijazah_transkrip', 'dupak'] } },
        });
        await expectRefused(
          usulan,
          422,
          () => run(action, usulan, pegawai),
          'Usulan belum dapat dikirim. Berkas yang belum diunggah: ' +
            'Ijazah dan Transkrip Nilai, DUPAK / Bukti Capaian Angka Kredit Terakhir.',
        );
      },
    );

    it.each([undefined, null, '   '])('FR-VB-4 TMS needs a reason (%j)', async (catatan) => {
      const usulan = await createUsulan(app, pegawai, 'verifikasi');
      // Neither a file marked sesuai nor a flagged file of another proposal is a reason
      await prisma.usulanBerkas.updateMany({
        where: { usulanId: usulan.id },
        data: { pemeriksaan: 'sesuai' },
      });
      const other = await createUsulan(app, users.pegawai_daerah, 'verifikasi');
      await prisma.usulanBerkas.updateMany({
        where: { usulanId: other.id },
        data: { pemeriksaan: 'perlu_perbaikan' },
      });
      await expectRefused(
        usulan,
        422,
        () => machine.decide(usulan, timJf, 'tms', catatan),
        'Keputusan TMS wajib disertai catatan atau berkas yang ditandai perlu perbaikan.',
      );
    });

    it('FR-VB-4 TMS accepts one flagged file instead of a catatan', async () => {
      const usulan = await createUsulan(app, pegawai, 'verifikasi', { catatan: 'Catatan lama' });
      await prisma.usulanBerkas.updateMany({
        where: { usulanId: usulan.id, jenisPersyaratan: 'skp' },
        data: { pemeriksaan: 'perlu_perbaikan' },
      });

      const result = await machine.decide(usulan, timJf, 'tms');
      expect(result).toMatchObject({ statusKey: 'perbaikan', catatan: 'Catatan lama' });
      expect((await logs(usulan))[0].catatan).toBeNull();
    });

    it('FR-VB-4 refuses a result other than ms or tms', async () => {
      const usulan = await createUsulan(app, pegawai, 'verifikasi');
      await expectRefused(usulan, 422, () => machine.decide(usulan, timJf, 'lulus', 'Catatan'));
    });

    it.each([null, '', '  '])('FR-MON-4 needs the surat and the sertifikat (%j)', async (path) => {
      const disetujui = await createUsulan(app, pegawai, 'disetujui');
      await expectRefused(
        disetujui,
        422,
        () => machine.issueSurat(disetujui, timJf, path),
        'Surat usulan wajib diunggah.',
      );
      const ditetapkan = await createUsulan(app, pegawai, 'ditetapkan');
      await expectRefused(
        ditetapkan,
        422,
        () => machine.complete(ditetapkan, timJf, path),
        'Sertifikat UKOM wajib diunggah.',
      );
    });
  });

  describe('fields set', () => {
    const OLD = new Date('2026-01-01T00:00:00.000Z');
    const now = () => expect.any(Date) as Date;

    /** Everything except these fields and `updatedAt` stays as it was. */
    async function expectChanges(usulan: Usulan, changes: Partial<Usulan>): Promise<Usulan> {
      const after = await fresh(usulan);
      expect(after).toEqual({ ...usulan, ...changes, updatedAt: after.updatedAt });
      return after;
    }

    function expectRecent(date: Date | null): void {
      expect(Math.abs(Date.now() - date!.getTime())).toBeLessThan(60_000);
    }

    it('submit and resubmit set submittedAt; the old result stays', async () => {
      const draft = await createUsulan(app, pegawai, null);
      await machine.submit(draft, pegawai);
      const sent = await expectChanges(draft, { statusKey: 'verifikasi', submittedAt: now() });
      expectRecent(sent.submittedAt);

      const perbaikan = await createUsulan(app, pegawai, 'perbaikan', {
        hasilVerifikasi: 'tms',
        catatan: 'SKP buram',
        verifiedById: timJf.id,
        verifiedAt: OLD,
        submittedAt: OLD,
      });
      await machine.resubmit(perbaikan, pegawai);
      const resent = await expectChanges(perbaikan, {
        statusKey: 'verifikasi',
        submittedAt: now(),
      });
      expectRecent(resent.submittedAt);
    });

    it('decide sets result, verifier and time, and catatan only if given', async () => {
      const ms = await createUsulan(app, pegawai, 'verifikasi', {
        catatan: 'Catatan lama',
        verifiedAt: OLD,
      });
      await machine.decide(ms, timJf, 'ms', '  ');
      const approved = await expectChanges(ms, {
        statusKey: 'disetujui',
        hasilVerifikasi: 'ms',
        verifiedById: timJf.id,
        verifiedAt: now(),
      });
      expectRecent(approved.verifiedAt);

      const tms = await createUsulan(app, pegawai, 'verifikasi', { catatan: 'Catatan lama' });
      await machine.decide(tms, superAdmin, 'tms', ' Perbaiki SKP ');
      await expectChanges(tms, {
        statusKey: 'perbaikan',
        hasilVerifikasi: 'tms',
        verifiedById: superAdmin.id,
        verifiedAt: now(),
        catatan: 'Perbaiki SKP',
      });
    });

    it('issueSurat and complete set their fields; the note goes to the log only', async () => {
      const usulan = await createUsulan(app, pegawai, 'disetujui', { catatan: 'Catatan lama' });
      const ditetapkan = await machine.issueSurat(usulan, timJf, 'usulan/a.pdf', 'Nota surat');
      await expectChanges(usulan, { statusKey: 'ditetapkan', suratUsulanPath: 'usulan/a.pdf' });

      await machine.complete(ditetapkan, timJf, 'usulan/b.pdf', ' Lulus ', 'Nota sertifikat');
      await expectChanges(ditetapkan, {
        statusKey: 'selesai',
        sertifikatPath: 'usulan/b.pdf',
        hasilUkom: 'Lulus',
      });
      expect((await logs(usulan)).map((l) => l.catatan)).toEqual(['Nota surat', 'Nota sertifikat']);
    });

    it('complete without hasilUkom clears the value left by a rollback', async () => {
      const usulan = await createUsulan(app, pegawai, 'ditetapkan', { hasilUkom: 'Lulus' });
      await machine.complete(usulan, timJf, 'usulan/b.pdf');
      await expectChanges(usulan, {
        statusKey: 'selesai',
        sertifikatPath: 'usulan/b.pdf',
        hasilUkom: null,
      });
    });
  });

  describe('transaction', () => {
    it('refuses a stale proposal and reports the real status', async () => {
      const stale = await createUsulan(app, pegawai, 'ditetapkan');
      await prisma.usulan.update({ where: { id: stale.id }, data: { statusKey: 'selesai' } });

      const message = 'Perubahan status dari "selesai"';
      await expectRefused(stale, 422, () => machine.complete(stale, timJf, 'x.pdf'), message);
      await expectRefused(
        stale,
        422,
        () => machine.rollback(stale, superAdmin, 'disetujui', 'Alasan'),
        message,
      );
    });

    it('lets exactly one of two simultaneous decisions win', async () => {
      const usulan = await createUsulan(app, pegawai, 'verifikasi');
      const results = await Promise.allSettled([
        machine.decide(usulan, timJf, 'ms'),
        machine.decide(usulan, superAdmin, 'tms', 'Perbaiki SKP'),
      ]);

      const won = results.filter((r) => r.status === 'fulfilled');
      const lost = results.filter((r) => r.status === 'rejected');
      expect([won.length, lost.length]).toEqual([1, 1]);
      expect(lost[0].reason).toMatchObject({ status: 422 });
      expect(await fresh(usulan)).toEqual(won[0].value);
      expect(await logs(usulan)).toHaveLength(1);
      expect(notify).toHaveBeenCalledTimes(1);
    });

    it('FR-MON-3 changes nothing when the log cannot be written', async () => {
      const usulan = await createUsulan(app, pegawai, 'disetujui');
      // issueSurat stores the actor only in the log, so only that insert breaks the foreign key
      const unknownActor = { ...timJf, id: 999_999 };
      await expect(machine.issueSurat(usulan, unknownActor, 'usulan/a.pdf')).rejects.toThrow(
        /foreign key/i,
      );

      expect(await fresh(usulan)).toEqual(usulan);
      expect(await logs(usulan)).toEqual([]);
      expect(notify).not.toHaveBeenCalled();
    });

    it('FR-MON-3 writes one log per change over the full lifecycle', async () => {
      let usulan = await createUsulan(app, pegawai, null);
      usulan = await machine.submit(usulan, pegawai);
      usulan = await machine.decide(usulan, timJf, 'tms', 'Perbaiki SKP');
      usulan = await machine.resubmit(usulan, pegawai);
      usulan = await machine.decide(usulan, timJf, 'ms');
      usulan = await machine.issueSurat(usulan, timJf, 'usulan/a.pdf');
      usulan = await machine.complete(usulan, timJf, 'usulan/b.pdf');
      usulan = await machine.rollback(usulan, superAdmin, 'ditetapkan', 'Sertifikat salah');

      expect((await logs(usulan)).map((l) => [l.fromStatus, l.toStatus, l.actorId])).toEqual([
        [null, 'verifikasi', pegawai.id],
        ['verifikasi', 'perbaikan', timJf.id],
        ['perbaikan', 'verifikasi', pegawai.id],
        ['verifikasi', 'disetujui', timJf.id],
        ['disetujui', 'ditetapkan', timJf.id],
        ['ditetapkan', 'selesai', timJf.id],
        ['selesai', 'ditetapkan', superAdmin.id],
      ]);
      expect(notify.mock.calls.map(([event, , catatan]) => [event, catatan])).toEqual([
        ['submit', null],
        ['decide', 'Perbaiki SKP'],
        ['resubmit', null],
        ['decide', null],
        ['issueSurat', null],
        ['complete', null],
        ['rollback', 'Sertifikat salah'],
      ]);
    });
  });

  describe('notifier', () => {
    it('is called once, after the commit, with the saved proposal', async () => {
      const usulan = await createUsulan(app, pegawai, 'verifikasi');
      // A second connection sees only committed data
      const other = new PrismaService();
      let seen: Usulan | undefined;
      notify.mockImplementation(async () => {
        seen = await other.usulan.findUniqueOrThrow({ where: { id: usulan.id } });
      });

      try {
        const result = await machine.decide(usulan, timJf, 'ms', 'Lengkap');
        expect(result.statusKey).toBe('disetujui');
        expect(seen).toEqual(result);
        expect(notify.mock.calls).toEqual([['decide', result, 'Lengkap']]);
      } finally {
        await other.$disconnect();
      }
    });

    it('cannot fail a saved change', async () => {
      const usulan = await createUsulan(app, pegawai, 'disetujui');
      notify.mockRejectedValue(new Error('notifier down'));

      const result = await machine.issueSurat(usulan, timJf, 'usulan/a.pdf');
      expect(result.statusKey).toBe('ditetapkan');
      expect(await fresh(usulan)).toEqual(result);
    });

    it('FR-NOT-1 is bound to the one that saves notifications', () => {
      expect(app.get(UsulanNotifier)).toBeInstanceOf(NotificationDispatcher);
    });
  });
});
