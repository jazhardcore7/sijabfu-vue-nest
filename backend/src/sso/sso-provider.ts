export interface SsoIdentity {
  nip: string;
  ssoId: string | null;
}

/** One row of the SSO directory. Nothing about it is trusted. */
export interface SsoPerson {
  nip: string;
  ssoId?: string | null;
  name?: string | null;
  email?: string | null;
  jabatan?: string | null;
  unitKerja?: string | null;
  satkerTipe?: string | null;
  satkerKode?: string | null;
  provinsiKode?: string | null;
}

/** Adapter for the SSO provider (FR-AUTH-1). Only the "fake" driver exists (PRD 13.1). */
export interface SsoProvider {
  /** Page the browser must open; the provider returns `state` to the callback. */
  redirectUrl(state: string): string;
  /** Identity from the callback query, or null when the callback is not valid. */
  identityFromCallback(query: Record<string, unknown>): SsoIdentity | null;
  /** Everyone, for the sync (FR-USR-2). Rejects when the service cannot be reached. */
  directory(): Promise<readonly SsoPerson[]>;
}

/** Driver problem with a message that may be shown to the user. */
export class SsoDriverError extends Error {}
