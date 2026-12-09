import { defineStore } from 'pinia';
import { ref } from 'vue';
import { ApiError, apiGet, apiPost, forgetCsrfToken } from '../api/http';

export type Role = 'pegawai' | 'admin_satker' | 'tim_jf' | 'super_admin' | 'pimpinan';

export interface AuthUser {
  id: number;
  nip: string;
  name: string;
  role: Role;
  roleLabel: string;
  canSubmitUsulan: boolean;
  /** Why not, when canSubmitUsulan is false. */
  submitDenied: string | null;
}

interface LoginResult {
  user: AuthUser;
  message: string;
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null);

  /** Asks the server who is signed in, so a deactivated user leaves at the next page. */
  async function refresh() {
    try {
      user.value = (await apiGet<{ user: AuthUser }>('auth/me')).user;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      user.value = null;
    }
  }

  function signedIn(result: LoginResult): string {
    forgetCsrfToken();
    user.value = result.user;
    return result.message;
  }

  /** Both logins return the welcome message. */
  async function loginLocal(nip: string, password: string) {
    // The guest session may have expired while the form was open
    forgetCsrfToken();
    return signedIn(await apiPost<LoginResult>('auth/login', { nip, password }));
  }

  async function loginSso(state: string, nip: string) {
    const query = new URLSearchParams({ state, nip }).toString();
    return signedIn(await apiGet<LoginResult>(`auth/sso/callback?${query}`));
  }

  async function logout() {
    const { message } = await apiPost<{ message: string }>('auth/logout');
    forgetCsrfToken();
    user.value = null;
    return message;
  }

  return { user, refresh, loginLocal, loginSso, logout };
});
