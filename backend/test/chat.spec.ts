import type { MessageView, ThreadItem } from '../src/chat/chat.service';
import type { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  csrf,
  newAgent,
  post,
  signedIn,
  type Actor,
  type Agent,
  type TestApp,
} from './support/app';

const DITOLAK = { message: 'Akses ditolak: halaman ini tidak tersedia untuk role Anda.' };
const TIDAK_ADA = { message: 'Halaman tidak ditemukan.' };

describe('Chat Box and Messenger', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let users: Record<'pegawai' | 'other' | 'admin' | 'timJf' | 'timJf2' | 'superAdmin', User>;
  let agents: Record<keyof typeof users, Agent>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await prisma.chatThread.deleteMany();
    // New users, so no test reaches the message limit of another
    const create = (actor: Actor, name: string) => createUser(app, { ...ACTORS[actor], name });
    users = {
      pegawai: await create('pegawai_daerah', 'Pegawai Satu'),
      other: await create('pegawai_pusat', 'Pegawai Dua'),
      admin: await create('admin_satker', 'Admin Chat Uji'),
      timJf: await create('tim_jf', 'Tim Satu'),
      timJf2: await create('tim_jf', 'Tim Dua'),
      superAdmin: await create('super_admin', 'Super Admin Uji'),
    };
    agents = {
      pegawai: await signedIn(app, users.pegawai),
      other: await signedIn(app, users.other),
      admin: await signedIn(app, users.admin),
      timJf: await signedIn(app, users.timJf),
      timJf2: await signedIn(app, users.timJf2),
      superAdmin: await signedIn(app, users.superAdmin),
    };
  });

  const send = async (agent: Agent, url: string, body: string) => {
    const response = await post(agent, url, { body });
    expect([response.status, response.body]).toEqual([201, { data: expect.anything() as unknown }]);
    return (response.body as { data: MessageView }).data;
  };
  const messages = async (agent: Agent, url: string) => {
    const response = await agent.get(url).expect(200);
    return (response.body as { data: MessageView[] }).data;
  };
  const inbox = async (agent: Agent) => {
    const response = await agent.get('/api/messenger').expect(200);
    return (response.body as { data: ThreadItem[] }).data;
  };
  const unread = async (agent: Agent) => {
    const response = await agent.get('/api/chat/unread-count').expect(200);
    return (response.body as { count: number }).count;
  };
  const threadOf = async (owner: User) => {
    const { id } = await prisma.chatThread.findUniqueOrThrow({ where: { ownerId: owner.id } });
    return `/api/messenger/${id}`;
  };

  it('FR-CHAT-1 the first message creates the one thread, and staff see it at the next poll', async () => {
    expect(await messages(agents.pegawai, '/api/chat')).toEqual([]);
    expect(await prisma.chatThread.count()).toBe(0);

    const sent = await send(agents.pegawai, '/api/chat', '  Halo Tim, berkas saya bagaimana? ');
    expect(sent).toMatchObject({
      body: 'Halo Tim, berkas saya bagaimana?',
      mine: true,
      sender: 'Pegawai Satu',
      senderRole: 'Pegawai',
    });
    await send(agents.pegawai, '/api/chat', 'Masih menunggu');
    expect(await prisma.chatThread.findMany()).toEqual([
      expect.objectContaining({
        ownerId: users.pegawai.id,
        lastMessageAt: expect.any(Date) as unknown,
      }),
    ]);

    expect(await inbox(agents.timJf)).toEqual([
      expect.objectContaining({
        name: 'Pegawai Satu',
        nip: users.pegawai.nip,
        role: 'pegawai',
        roleLabel: 'Pegawai',
        snippet: 'Masih menunggu',
        unread: 2,
      }),
    ]);
    const url = await threadOf(users.pegawai);
    const response = await agents.timJf.get(`${url}?after=0`).expect(200);
    expect(response.body).toMatchObject({
      thread: { name: 'Pegawai Satu', nip: users.pegawai.nip, roleLabel: 'Pegawai' },
      data: [{ body: 'Halo Tim, berkas saya bagaimana?', mine: false }, { body: 'Masih menunggu' }],
    });
  });

  it('FR-CHAT-1 two first messages at once give one thread with both', async () => {
    await Promise.all(['Satu', 'Dua'].map((body) => send(agents.pegawai, '/api/chat', body)));
    expect(await prisma.chatThread.count()).toBe(1);
    const bodies = (await messages(agents.pegawai, '/api/chat')).map(({ body }) => body);
    expect(bodies.sort()).toEqual(['Dua', 'Satu']);
  });

  it('FR-CHAT-1 polling gives only the messages after an id', async () => {
    const first = await send(agents.pegawai, '/api/chat', 'Pertanyaan');
    const url = await threadOf(users.pegawai);
    await send(agents.timJf, url, 'Jawaban Tim JF');

    const poll = await messages(agents.pegawai, `/api/chat?after=${first.id}`);
    expect(poll).toEqual([
      expect.objectContaining({
        body: 'Jawaban Tim JF',
        mine: false,
        sender: 'Tim Satu',
        senderRole: 'Tim Pembinaan JF',
      }),
    ]);
    expect(await messages(agents.pegawai, `/api/chat?after=${poll[0].id}`)).toEqual([]);
    for (const after of ['abc', '-1', '99999999999999999999', '']) {
      expect(await messages(agents.pegawai, `/api/chat?after=${after}`)).toHaveLength(2);
    }
    expect(await messages(agents.pegawai, '/api/chat?after[a]=1')).toHaveLength(2);
  });

  it('FR-CHAT-1 the owner has read staff messages after opening or polling the thread', async () => {
    const { id } = await send(agents.pegawai, '/api/chat', 'Halo');
    const url = await threadOf(users.pegawai);
    await send(agents.timJf, url, 'Balasan 1');
    await send(agents.superAdmin, url, 'Balasan 2');
    expect(await unread(agents.pegawai)).toBe(2);
    expect(await unread(agents.other)).toBe(0);

    await messages(agents.pegawai, `/api/chat?after=${id}`);
    expect(await unread(agents.pegawai)).toBe(0);
    // The owner's own message is still unread for the team
    expect(await unread(agents.timJf)).toBe(1);

    await send(agents.timJf, url, 'Balasan 3');
    expect(await unread(agents.pegawai)).toBe(1);
  });

  it('FR-CHAT-2 shares one inbox: latest first, read by one is read for the whole team', async () => {
    await send(agents.pegawai, '/api/chat', 'Pesan lama');
    await send(agents.other, '/api/chat', 'Pesan baru');
    // An empty thread is not listed
    await prisma.chatThread.create({ data: { ownerId: users.admin.id } });

    for (const agent of [agents.timJf, agents.timJf2, agents.superAdmin]) {
      const names = (await inbox(agent)).map(({ name }) => name);
      expect(names).toEqual(['Pegawai Dua', 'Pegawai Satu']);
      expect(await unread(agent)).toBe(2);
    }

    const url = await threadOf(users.pegawai);
    expect(await messages(agents.timJf, url)).toHaveLength(1);
    expect((await inbox(agents.timJf2)).map(({ unread: count }) => count)).toEqual([1, 0]);
    expect(await unread(agents.superAdmin)).toBe(1);

    // A reply moves the thread up and is not unread for the team
    await send(agents.timJf2, url, 'Balasan');
    const [first] = await inbox(agents.timJf);
    expect(first).toMatchObject({ name: 'Pegawai Satu', snippet: 'Balasan', unread: 0 });
    expect(await unread(agents.timJf)).toBe(1);
  });

  it('FR-CHAT-2 shortens the last message to 80 characters in the inbox', async () => {
    await send(agents.pegawai, '/api/chat', 'a'.repeat(80));
    expect((await inbox(agents.timJf))[0].snippet).toBe('a'.repeat(80));
    await send(agents.pegawai, '/api/chat', `${'a'.repeat(79)} bc`);
    expect((await inbox(agents.timJf))[0].snippet).toBe(`${'a'.repeat(79)}...`);
  });

  it('FR-CHAT-2 marks as read only what was fetched', async () => {
    const { id: first } = await send(agents.pegawai, '/api/chat', 'Pertama');
    const findMany = prisma.chatMessage.findMany.bind(prisma.chatMessage);
    const spy = jest.spyOn(prisma.chatMessage, 'findMany').mockImplementationOnce(((
      args: Parameters<typeof findMany>[0],
    ) =>
      findMany(args).then(async (rows) => {
        // Arrives between reading and marking
        await send(agents.pegawai, '/api/chat', 'Menyusul');
        return rows;
      })) as never);
    const url = await threadOf(users.pegawai);
    expect((await messages(agents.timJf, url)).map(({ id }) => id)).toEqual([first]);
    spy.mockRestore();
    expect(await unread(agents.timJf)).toBe(1);
    expect(await messages(agents.timJf, `${url}?after=${first}`)).toHaveLength(1);
    expect(await unread(agents.timJf)).toBe(0);
  });

  it('FR-CHAT-3 Super Admin reads and answers every thread; another staff member is not "mine"', async () => {
    await send(agents.pegawai, '/api/chat', 'Halo');
    const url = await threadOf(users.pegawai);
    await send(agents.timJf, url, 'Dari Tim JF');
    expect((await send(agents.superAdmin, url, 'Balasan Super Admin')).mine).toBe(true);

    expect((await messages(agents.superAdmin, url)).map(({ mine }) => mine)).toEqual([
      false,
      false,
      true,
    ]);
    expect((await messages(agents.pegawai, '/api/chat')).at(-1)).toMatchObject({
      body: 'Balasan Super Admin',
      senderRole: 'Super Admin',
    });
  });

  it('FR-CHAT-3 staff do not start threads', async () => {
    for (const agent of [agents.timJf, agents.superAdmin]) {
      const own = await post(agent, '/api/chat', { body: 'x' });
      expect([own.status, own.body]).toEqual([403, DITOLAK]);
      await agent.get('/api/chat').expect(403);
      for (const id of ['0', '99999', 'abc', '99999999999999999999']) {
        const reply = await post(agent, `/api/messenger/${id}`, { body: 'x' });
        expect([reply.status, reply.body]).toEqual([404, TIDAK_ADA]);
        await agent.get(`/api/messenger/${id}`).expect(404);
      }
    }
    expect(await prisma.chatThread.count()).toBe(0);
  });

  it('FR-CHAT-4 refuses an empty message and more than 2000 characters', async () => {
    await send(agents.pegawai, '/api/chat', 'a'.repeat(2000));
    const url = await threadOf(users.pegawai);
    for (const [body, message] of [
      ['a'.repeat(2001), 'Pesan maksimal 2000 karakter.'],
      ['', 'Pesan tidak boleh kosong.'],
      [' \n ', 'Pesan tidak boleh kosong.'],
      [undefined, 'Pesan tidak boleh kosong.'],
      [['a'], 'Pesan tidak boleh kosong.'],
    ] as const) {
      for (const response of [
        await post(agents.pegawai, '/api/chat', { body }),
        await post(agents.timJf, url, { body }),
      ]) {
        expect([response.status, response.body]).toEqual([
          422,
          { message, errors: { body: [message] } },
        ]);
      }
    }
    expect(await prisma.chatMessage.count()).toBe(1);
  });

  it('FR-CHAT-4 stores and returns HTML as it was typed', async () => {
    const body = '<script>alert("x")</script><b>tebal</b>\nbaris dua';
    await send(agents.pegawai, '/api/chat', body);
    const [message] = await messages(agents.timJf, await threadOf(users.pegawai));
    expect(message.body).toBe(body);
  });

  it('FR-CHAT-4 allows 30 messages per minute per user, in all threads together', async () => {
    await send(agents.pegawai, '/api/chat', 'Satu');
    await send(agents.other, '/api/chat', 'Dua');
    const urls = [await threadOf(users.pegawai), await threadOf(users.other)];
    for (let i = 0; i < 30; i += 1) await send(agents.timJf, urls[i % 2], `Pesan ${i}`);
    const limited = await post(agents.timJf, urls[0], { body: 'Pesan 31' });
    expect([limited.status, limited.body]).toEqual([
      429,
      { message: 'Terlalu banyak pesan. Coba lagi sebentar lagi.' },
    ]);
    expect(await prisma.chatMessage.count()).toBe(32);
    // Reading goes on, and others are not limited
    await messages(agents.timJf, urls[0]);
    await send(agents.timJf2, urls[0], 'Masih bisa');
  });

  it('FR-SATKER-17 Admin Satker has an own thread, shown with the role label', async () => {
    await send(agents.admin, '/api/chat', 'Halo Tim, pertanyaan usulan');
    expect(await inbox(agents.timJf)).toEqual([
      expect.objectContaining({
        name: 'Admin Chat Uji',
        role: 'admin_satker',
        roleLabel: 'Admin Satuan Kerja Provinsi',
      }),
    ]);
    await send(agents.timJf, await threadOf(users.admin), 'Silakan, kami bantu');
    expect(await unread(agents.admin)).toBe(1);
    expect(await messages(agents.admin, '/api/chat')).toHaveLength(2);
    expect(await unread(agents.admin)).toBe(0);
  });

  it('FR-SATKER-17, FR-RBAC-2 nobody but staff opens Messenger or another thread', async () => {
    await send(agents.pegawai, '/api/chat', 'Rahasia pegawai satu');
    const url = await threadOf(users.pegawai);
    // Also not the owner, through Messenger
    for (const agent of [agents.admin, agents.other, agents.pegawai]) {
      for (const response of [
        await agent.get('/api/messenger'),
        await agent.get(url),
        await post(agent, url, { body: 'Menyusup' }),
      ]) {
        expect([response.status, response.body]).toEqual([403, DITOLAK]);
      }
    }
    for (const agent of [agents.admin, agents.other]) {
      expect(await messages(agent, '/api/chat?after=0')).toEqual([]);
      expect(await unread(agent)).toBe(0);
    }
    expect(await prisma.chatMessage.count()).toBe(1);
    expect(await unread(agents.timJf)).toBe(1);
  });

  it('PRD 5.8 decides by role who reads: a pegawai who became staff reads for the team', async () => {
    await send(agents.pegawai, '/api/chat', 'Sebelum pindah');
    await prisma.user.update({ where: { id: users.pegawai.id }, data: { role: 'tim_jf' } });
    await messages(agents.pegawai, await threadOf(users.pegawai));
    expect(await unread(agents.timJf)).toBe(0);
  });

  it('PRD 9 needs a session, and the CSRF token to send', async () => {
    await send(agents.pegawai, '/api/chat', 'Halo');
    const url = await threadOf(users.pegawai);
    for (const path of ['/api/chat', '/api/chat/unread-count', '/api/messenger', url]) {
      await newAgent(app).get(path).expect(401);
    }
    await csrf(agents.timJf);
    await agents.pegawai.post('/api/chat').send({ body: 'x' }).expect(403);
    await agents.timJf.post(url).send({ body: 'x' }).expect(403);
    expect(await prisma.chatMessage.count()).toBe(1);
  });
});
