import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage, InboxData } from '../api/chat';
import { initials } from '../api/tim-kerja';
import type { AuthUser } from '../stores/auth';
import { ACTORS, fakeApi, openApp, type FakeResponse } from '../test/app';

enableAutoUnmount(afterEach);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const HTML = '<img src=x onerror="alert(1)"><b>tebal</b>';

const message = (id: number, data: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  body: `Pesan ${id}`,
  mine: false,
  sender: 'Tim Satu',
  senderRole: 'Tim Pembinaan JF',
  createdAt: '2026-12-03T05:12:00.000Z',
  ...data,
});
const thread = (id: number, unread = 0): InboxData['data'][number] => ({
  id,
  name: `Pegawai ${id}`,
  nip: `NIP-${id}`,
  role: 'admin_satker',
  roleLabel: 'Admin Satuan Kerja Provinsi',
  snippet: HTML,
  lastMessageAt: '2026-12-03T05:12:00.000Z',
  unread,
});

type Handlers = Record<string, (init?: RequestInit) => FakeResponse>;

async function open(path: string, user: AuthUser, handlers: Handlers) {
  const fetchMock = fakeApi(() => user, {
    'GET /api/chat/unread-count': () => ({ body: { count: 0 } }),
    ...handlers,
  });
  const urls = (method = 'GET') =>
    fetchMock.mock.calls
      .filter(([url, init]) => (init?.method ?? 'GET') === method && !url.includes('/auth/'))
      .map(([url]) => url)
      .filter((url) => !/(unread-count|notifications)$/.test(url));
  const bodies = () =>
    fetchMock.mock.calls
      .filter(([, init]) => init?.method === 'POST')
      .map(([, init]) => JSON.parse(init?.body as string) as object);
  return { ...(await openApp(path)), urls, bodies };
}
const shown = (wrapper: VueWrapper) =>
  wrapper.findAll('.chat-msg').map((item) => Number(item.attributes('data-message-id')));
const badge = (wrapper: VueWrapper) => wrapper.find('.sidebar-unread');

/** The fake timers must be there before the page starts to poll. */
const fakeTimers = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

describe('Chat Box', () => {
  it('FR-CHAT-4 shows messages as text, never as HTML', async () => {
    const { wrapper } = await open('/chat', ACTORS.pegawai_daerah, {
      'GET /api/chat': () => ({
        body: { data: [message(1, { body: HTML, sender: '<i>Tim</i>' }), message(2)] },
      }),
    });
    const first = wrapper.get('[data-message-id="1"]');
    expect(first.get('.chat-body').text()).toBe(HTML);
    expect(first.get('.chat-meta').text()).toBe(
      '<i>Tim</i> · Tim Pembinaan JF · 03 Des 2026 12:12',
    );
    expect(wrapper.findAll('.chat-msg img, .chat-msg b, .chat-msg i')).toHaveLength(0);
  });

  it('FR-CHAT-1 asks every 5 seconds for newer messages, and stops when the page is left', async () => {
    fakeTimers();
    let next: FakeResponse = { body: { data: [] } };
    const { wrapper, router, urls } = await open('/chat', ACTORS.admin_satker, {
      'GET /api/chat': () => next,
    });
    expect(wrapper.get('.chat-empty').text()).toBe(
      'Belum ada pesan. Tulis pertanyaan Anda untuk Tim Pembinaan JF.',
    );
    expect(urls()).toEqual(['/api/chat']);

    await vi.advanceTimersByTimeAsync(4999);
    expect(urls()).toHaveLength(1);
    next = { body: { data: [message(3), message(4)] } };
    await vi.advanceTimersByTimeAsync(1);
    expect(urls().at(-1)).toBe('/api/chat?after=0');
    expect(shown(wrapper)).toEqual([3, 4]);
    expect(wrapper.find('.chat-empty').exists()).toBe(false);

    // A failed round is not shown, and the next one goes on
    next = { status: 500, body: { message: 'Rusak' } };
    await vi.advanceTimersByTimeAsync(5000);
    expect(wrapper.get('.chat-error').attributes()).toHaveProperty('hidden');
    next = { body: { data: [message(5)] } };
    await vi.advanceTimersByTimeAsync(5000);
    expect(urls().slice(-2)).toEqual(['/api/chat?after=4', '/api/chat?after=4']);
    expect(shown(wrapper)).toEqual([3, 4, 5]);

    await router.push('/alur-layanan');
    await flushPromises();
    const before = urls().length;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(urls()).toHaveLength(before);
  });

  it('FR-CHAT-1 does not miss a message that arrived just before the own one', async () => {
    fakeTimers();
    let next = [message(1)];
    const { wrapper, urls } = await open('/chat', ACTORS.pegawai_pusat, {
      'GET /api/chat': () => ({ body: { data: next } }),
      'POST /api/chat': () => ({ status: 201, body: { data: message(3, { mine: true }) } }),
    });
    await wrapper.get('#chat-input').setValue('Halo');
    await wrapper.get('[data-form="chat"]').trigger('submit');
    await flushPromises();
    expect(shown(wrapper)).toEqual([1, 3]);

    next = [message(2), message(3, { mine: true })];
    await vi.advanceTimersByTimeAsync(5000);
    expect(urls().at(-1)).toBe('/api/chat?after=1');
    expect(shown(wrapper)).toEqual([1, 2, 3]);
    expect(wrapper.get('[data-message-id="3"]').classes()).toContain('mine');
    expect(wrapper.get('[data-message-id="2"]').classes()).toContain('theirs');
  });

  it('FR-CHAT-4 sends once, counts the characters and keeps the text when refused', async () => {
    let answer: FakeResponse = { status: 429, body: { message: 'Terlalu banyak pesan.' } };
    const { wrapper, bodies } = await open('/chat', ACTORS.pegawai_pusat, {
      'GET /api/chat': () => ({ body: { data: [] } }),
      'POST /api/chat': () => answer,
    });
    const input = wrapper.get<HTMLTextAreaElement>('#chat-input');
    const submit = async () => {
      const form = wrapper.get('[data-form="chat"]');
      void form.trigger('submit');
      await form.trigger('submit');
      await flushPromises();
    };
    expect(input.attributes('maxlength')).toBe('2000');

    await input.setValue('  \n ');
    await submit();
    expect(wrapper.get('.chat-error').text()).toBe('Pesan tidak boleh kosong.');
    expect(bodies()).toHaveLength(0);

    await input.setValue(' Halo ');
    expect(wrapper.get('.chat-counter').text()).toBe('6/2000');
    await submit();
    expect(bodies()).toEqual([{ body: 'Halo' }]);
    expect(wrapper.get('.chat-error').text()).toBe('Terlalu banyak pesan.');
    expect(input.element.value).toBe(' Halo ');

    answer = { status: 201, body: { data: message(1, { mine: true }) } };
    await submit();
    expect(shown(wrapper)).toEqual([1]);
    expect(wrapper.get('.chat-error').attributes()).toHaveProperty('hidden');
    expect([input.element.value, wrapper.get('.chat-counter').text()]).toEqual(['', '0/2000']);
  });

  it('has an error state with a way to try again', async () => {
    let fail = true;
    const { wrapper } = await open('/chat', ACTORS.pegawai_pusat, {
      'GET /api/chat': () =>
        fail ? { status: 500, body: { message: 'Rusak' } } : { body: { data: [message(1)] } },
    });
    expect(wrapper.get('.alert--error').text()).toContain('Rusak');
    fail = false;
    await wrapper.get('[data-action="retry"]').trigger('click');
    await flushPromises();
    expect(shown(wrapper)).toEqual([1]);
  });
});

describe('unread badge (PRD 3.3)', () => {
  it('FR-CHAT-1 shows the count on Chat Box and follows page changes and reading', async () => {
    let count = 2;
    const { wrapper, router } = await open('/regulasi', ACTORS.admin_satker, {
      'GET /api/chat/unread-count': () => ({ body: { count } }),
      'GET /api/chat': () => {
        count = 0;
        return { body: { data: [message(1)] } };
      },
    });
    expect(badge(wrapper).text()).toBe('2 pesan belum dibaca');
    expect(wrapper.get('[data-menu-route="chat.index"]').find('.sidebar-unread').exists()).toBe(
      true,
    );
    count = 3;
    await router.push('/tim-kerja');
    await flushPromises();
    expect(badge(wrapper).attributes('data-chat-unread')).toBe('3');
    await router.push('/chat');
    await flushPromises();
    expect(badge(wrapper).exists()).toBe(false);
  });

  it('FR-CHAT-3 is not asked for a Super Admin, who has no chat menu', async () => {
    const fetchMock = fakeApi(() => ACTORS.super_admin);
    const { wrapper } = await openApp('/dashboard');
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith('unread-count'))).toBe(false);
    expect(badge(wrapper).exists()).toBe(false);
  });
});

describe('Messenger', () => {
  const threadData = (id: number, data: ChatMessage[]) => ({
    body: {
      thread: {
        id,
        name: `Pegawai ${id}`,
        nip: `NIP-${id}`,
        roleLabel: 'Admin Satuan Kerja Provinsi',
      },
      data,
    },
  });

  it('FR-CHAT-2 lists the threads with role, unread count and the last message as text', async () => {
    const { wrapper } = await open('/messenger', ACTORS.tim_jf, {
      'GET /api/messenger': () => ({ body: { data: [thread(2, 3), thread(1)] } }),
    });
    const items = wrapper.findAll('.thread-item');
    expect(items.map((item) => item.attributes('href'))).toEqual(['/messenger/2', '/messenger/1']);
    expect(items[0].get('.thread-level').attributes('data-level')).toBe('admin_satker');
    expect(items[0].get('.thread-level').text()).toBe('Admin Satuan Kerja Provinsi');
    expect(items[0].get('.thread-snippet').text()).toBe(HTML);
    expect(items[0].find('img, b').exists()).toBe(false);
    expect(items[0].get('.unread-badge').text()).toBe('3 pesan belum dibaca');
    expect(items[1].find('.unread-badge').exists()).toBe(false);
    expect(wrapper.get('.messenger-empty').text()).toContain('Pilih pesan dari daftar');
    expect(badge(wrapper).attributes('data-chat-unread')).toBe('3');
  });

  it('FR-CHAT-2, FR-CHAT-3 opens a thread, answers it and polls only that one', async () => {
    fakeTimers();
    let inbox = [thread(2, 1), thread(1, 1)];
    const { wrapper, router, urls, bodies } = await open('/messenger/1', ACTORS.super_admin, {
      'GET /api/messenger': () => ({ body: { data: inbox } }),
      'GET /api/messenger/1': () => threadData(1, [message(10)]),
      'GET /api/messenger/2': () => threadData(2, [message(20)]),
      'POST /api/messenger/2': () => ({ status: 201, body: { data: message(21) } }),
    });
    expect(wrapper.get('.active-header').text()).toContain('NIP NIP-1');
    expect(wrapper.get('.messenger').classes()).toContain('has-active');
    const active = wrapper.get('[data-thread="1"]');
    expect(active.classes()).toContain('active');
    expect(active.attributes('aria-current')).toBe('page');
    // Being read, so without a count
    expect(active.find('.unread-badge').exists()).toBe(false);

    await wrapper.get('#chat-input').setValue('Belum dikirim');
    await wrapper.get('[data-thread="2"]').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/messenger/2');
    expect(shown(wrapper)).toEqual([20]);
    expect(wrapper.get<HTMLTextAreaElement>('#chat-input').element.value).toBe('');

    await wrapper.get('#chat-input').setValue('Balasan');
    await wrapper.get('[data-form="chat"]').trigger('submit');
    await flushPromises();
    expect(bodies()).toEqual([{ body: 'Balasan' }]);
    expect(shown(wrapper)).toEqual([20, 21]);

    const before = urls().length;
    inbox = [thread(3, 4)];
    await vi.advanceTimersByTimeAsync(5000);
    const polled = urls().slice(before);
    expect(polled).toContain('/api/messenger/2?after=20');
    expect(polled.some((url) => url.startsWith('/api/messenger/1'))).toBe(false);
    expect(wrapper.findAll('.thread-item').map((item) => item.attributes('data-thread'))).toEqual([
      '3',
    ]);

    await router.push('/alur-layanan');
    await flushPromises();
    const left = urls().length;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(urls()).toHaveLength(left);
  });

  it('FR-CHAT-2 keeps the list when a refresh fails, and shows 404 for an unknown thread', async () => {
    fakeTimers();
    let fail = false;
    const { wrapper, router } = await open('/messenger', ACTORS.tim_jf, {
      'GET /api/messenger': () =>
        fail ? { status: 500, body: { message: 'Rusak' } } : { body: { data: [] } },
    });
    expect(wrapper.get('.thread-empty').text()).toBe('Belum ada pesan dari pegawai.');
    fail = true;
    await vi.advanceTimersByTimeAsync(5000);
    expect(wrapper.find('.alert--error').exists()).toBe(false);
    expect(wrapper.find('.thread-empty').exists()).toBe(true);

    await router.push('/messenger/99');
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('not-found');
  });
});

describe('Tim Kerja', () => {
  const anggota = {
    id: 4,
    name: 'Rina Pembina, S.ST.',
    nip: '111',
    jabatan: null,
    bidang: 'Biro SDM',
  };

  it('FR-TK-1 makes initials without titles', () => {
    expect(initials('Rina Pembina, S.ST.')).toBe('RP');
    expect(initials('  budi ')).toBe('B');
    expect(initials('Admin Tim Kerja (PIC)')).toBe('AT');
    expect(initials('')).toBe('');
  });

  it('FR-TK-1 shows the members, their number and the contact card', async () => {
    const { wrapper } = await open('/tim-kerja', ACTORS.tim_jf, {
      'GET /api/tim-kerja': () => ({ body: { data: [anggota] } }),
    });
    expect(wrapper.get('.tim-stat-num').text()).toBe('1');
    const card = wrapper.get('[data-anggota="4"]');
    expect(card.attributes('href')).toBe('/tim-kerja/4');
    for (const text of ['RP', 'Rina Pembina, S.ST.', 'NIP. 111', 'Tim Pembinaan JF', 'Biro SDM']) {
      expect(card.text()).toContain(text);
    }
    expect(wrapper.get('.contact-card').text()).toContain('jabatanfungsional@bps.go.id');
  });

  it('FR-TK-1 has an empty state', async () => {
    const { wrapper } = await open('/tim-kerja', ACTORS.pegawai_pusat, {
      'GET /api/tim-kerja': () => ({ body: { data: [] } }),
    });
    expect(wrapper.get('.empty-state').text()).toBe(
      'Belum ada anggota Tim Pembinaan JF yang terdaftar.',
    );
  });

  it('FR-TK-1, FR-SATKER-17 offers "Chat dengan Tim Pembinaan" to pegawai and Admin Satker', async () => {
    for (const [actor, user] of Object.entries(ACTORS)) {
      const { wrapper } = await open('/tim-kerja/4', user, {
        'GET /api/tim-kerja/4': () => ({ body: { data: { ...anggota, kontak: '0812' } } }),
      });
      expect(wrapper.get('.tp-grid').text()).toContain('0812');
      expect(document.title).toBe('Portal JF BPS RI - Profile Tim Pembinaan');
      const chat = wrapper.find('[data-action="chat-tim"]');
      // Pegawai and Admin Satker own a thread; staff and Pimpinan (stage 3) do not
      const mayChat = user.role === 'pegawai' || user.role === 'admin_satker';
      expect([actor, chat.exists()]).toEqual([actor, mayChat]);
      if (mayChat) expect(chat.attributes('href')).toBe('/chat');
      wrapper.unmount();
    }
  });

  it('FR-TK-1 opens the 404 page for an unknown profile', async () => {
    const { router } = await open('/tim-kerja/99', ACTORS.pegawai_pusat, {});
    expect(router.currentRoute.value.name).toBe('not-found');
  });
});
