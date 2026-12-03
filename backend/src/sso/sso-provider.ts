export interface SsoIdentity {
  nip: string;
  ssoId: string | null;
}

/** Adapter for the SSO provider (FR-AUTH-1). Only the "fake" driver exists (PRD 13.1). */
export interface SsoProvider {
  /** Page the browser must open; the provider returns `state` to the callback. */
  redirectUrl(state: string): string;
  /** Identity from the callback query, or null when the callback is not valid. */
  identityFromCallback(query: Record<string, unknown>): SsoIdentity | null;
}

/** Driver problem with a message that may be shown to the user. */
export class SsoDriverError extends Error {}
