export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly errors: Record<string, string[]> = {},
  ) {
    super(message);
  }
}

let csrfToken: string | null = null;
let onUnauthorized: (error: ApiError) => void = () => {};

/** Called when a signed-in user's session ended or the account was deactivated. */
export function setUnauthorizedHandler(handler: (error: ApiError) => void) {
  onUnauthorized = handler;
}

/** The token belongs to one session: call this after login and logout. */
export function forgetCsrfToken() {
  csrfToken = null;
}

async function send(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, init);
  } catch {
    throw new ApiError(0, 'Server tidak dapat dihubungi. Coba lagi.');
  }
  const body = (await response.json().catch(() => ({}))) as {
    message?: string;
    errors?: Record<string, string[]>;
  };
  if (response.ok) return body;

  const error = new ApiError(
    response.status,
    body.message ?? 'Terjadi kesalahan pada server.',
    body.errors,
  );
  if (error.status === 401) {
    forgetCsrfToken();
    onUnauthorized(error);
  }
  throw error;
}

export function apiGet<T>(path: string): Promise<T> {
  return send(path) as Promise<T>;
}

/** Sends JSON, or multipart when the body is a FormData. */
export function apiPost<T>(path: string, body: object = {}): Promise<T> {
  return write<T>('POST', path, body);
}

export function apiPut<T>(path: string, body: object): Promise<T> {
  return write<T>('PUT', path, body);
}

export function apiPatch<T>(path: string, body: object): Promise<T> {
  return write<T>('PATCH', path, body);
}

export function apiDelete<T>(path: string): Promise<T> {
  return write<T>('DELETE', path, {});
}

/** Text of the CSRF guard of the API: the request was refused before anything happened. */
const CSRF_REFUSED = 'Token keamanan tidak valid. Muat ulang halaman, lalu coba lagi.';

async function write<T>(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body: object,
  retry = true,
): Promise<T> {
  csrfToken ??= (await apiGet<{ csrfToken: string }>('auth/csrf')).csrfToken;
  const isForm = body instanceof FormData;
  try {
    return (await send(path, {
      method,
      headers: {
        // The browser sets the multipart type itself, with its boundary
        ...(isForm ? {} : { 'Content-Type': 'application/json' }),
        'X-CSRF-Token': csrfToken,
      },
      body: isForm ? body : JSON.stringify(body),
    })) as T;
  } catch (error) {
    // The session changed meanwhile, for example a new login in another tab: ask for its token once
    if (
      retry &&
      error instanceof ApiError &&
      error.status === 403 &&
      error.message === CSRF_REFUSED
    ) {
      csrfToken = null;
      return write<T>(method, path, body, false);
    }
    throw error;
  }
}
