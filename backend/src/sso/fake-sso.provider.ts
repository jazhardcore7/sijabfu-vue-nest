import { FAKE_DIRECTORY } from './fake-directory';
import type { SsoIdentity, SsoPerson, SsoProvider } from './sso-provider';

/** Local simulation page where a NIP is typed (FR-USR-3). */
export class FakeSsoProvider implements SsoProvider {
  redirectUrl(state: string): string {
    return `/sso-simulasi?${new URLSearchParams({ state }).toString()}`;
  }

  identityFromCallback(query: Record<string, unknown>): SsoIdentity | null {
    const nip = typeof query.nip === 'string' ? query.nip.trim() : '';
    if (nip === '') return null;
    // A NIP outside the directory is passed on; AuthService matches it against the users
    return { nip, ssoId: FAKE_DIRECTORY.find((p) => p.nip === nip)?.ssoId ?? null };
  }

  directory(): Promise<readonly SsoPerson[]> {
    return Promise.resolve(FAKE_DIRECTORY);
  }
}
