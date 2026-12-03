import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiPost, forgetCsrfToken } from './http';

afterEach(() => vi.unstubAllGlobals());

const REFUSED = 'Token keamanan tidak valid. Muat ulang halaman, lalu coba lagi.';

/** Answers in order; records the token of each POST. */
function fakeFetch(posts: { status: number; message?: string }[]) {
  const tokens: string[] = [];
  let csrf = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/auth/csrf') {
        csrf += 1;
        return Promise.resolve(new Response(JSON.stringify({ csrfToken: `token-${csrf}` })));
      }
      tokens.push((init?.headers as Record<string, string>)['X-CSRF-Token']);
      const { status, message = 'ok' } = posts.shift()!;
      return Promise.resolve(new Response(JSON.stringify({ message }), { status }));
    }),
  );
  return tokens;
}

describe('CSRF token', () => {
  it('asks for a new token once when the session changed in another tab', async () => {
    forgetCsrfToken();
    const tokens = fakeFetch([{ status: 200 }, { status: 403, message: REFUSED }, { status: 200 }]);
    await apiPost('chat', { body: 'a' });
    await expect(apiPost('chat', { body: 'b' })).resolves.toEqual({ message: 'ok' });
    expect(tokens).toEqual(['token-1', 'token-1', 'token-2']);
  });

  it('does not retry other refusals, nor a second CSRF refusal', async () => {
    forgetCsrfToken();
    const tokens = fakeFetch([
      { status: 403, message: 'Akses ditolak.' },
      { status: 403, message: REFUSED },
      { status: 403, message: REFUSED },
    ]);
    await expect(apiPost('chat')).rejects.toEqual(new ApiError(403, 'Akses ditolak.'));
    await expect(apiPost('chat')).rejects.toEqual(new ApiError(403, REFUSED));
    expect(tokens).toEqual(['token-1', 'token-1', 'token-2']);
  });
});
