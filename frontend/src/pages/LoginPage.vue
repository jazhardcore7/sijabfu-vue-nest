<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { apiGet } from '../api/http';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import ThemeToggle from '../components/ThemeToggle.vue';
import { INTENDED_KEY, intendedPath } from '../router/intended';
import { type Role, useAuthStore } from '../stores/auth';
import { useFlashStore } from '../stores/flash';

const auth = useAuthStore();
const flash = useFlashStore();
const route = useRoute();
const router = useRouter();

const notice = ref(flash.take());
const localEnabled = ref<boolean | null>(null);
const nip = ref('');
const password = ref('');
const showPassword = ref(false);
const busy = ref(false);

interface DemoAccount {
  nip: string;
  name: string;
  role: Role;
  roleLabel: string;
  jabatan: string | null;
  unitKerja: string | null;
}

const demoAccounts = ref<DemoAccount[]>([]);
const demoRole = ref<Role | null>(null);
const demoRoles = computed(() => {
  const seen = new Map<Role, string>();
  for (const a of demoAccounts.value) if (!seen.has(a.role)) seen.set(a.role, a.roleLabel);
  return [...seen].map(([role, label]) => ({ role, label }));
});
const demoShown = computed(() => demoAccounts.value.filter((a) => a.role === demoRole.value));
const demoNip = ref<string | null>(null);

function fail(error: unknown) {
  notice.value = {
    type: 'error',
    message: error instanceof Error ? error.message : String(error),
  };
}

onMounted(async () => {
  try {
    localEnabled.value = (await apiGet<{ localEnabled: boolean }>('auth/config')).localEnabled;
  } catch (error) {
    fail(error);
  }
  try {
    demoAccounts.value = (await apiGet<{ accounts: DemoAccount[] }>('auth/demo-accounts')).accounts;
    demoRole.value = demoAccounts.value[0]?.role ?? null;
  } catch {
    // The demo list is optional; the normal logins still work
  }
});

async function run(work: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  try {
    await work();
  } catch (error) {
    fail(error);
  } finally {
    busy.value = false;
  }
}

const loginSso = () =>
  run(async () => {
    const { url } = await apiGet<{ url: string }>('auth/sso/redirect');
    sessionStorage.setItem(INTENDED_KEY, intendedPath(route.query.redirect));
    if (url.startsWith('/')) await router.push(url);
    else window.location.assign(url);
  });

const loginLocal = () =>
  run(async () => {
    flash.show('success', await auth.loginLocal(nip.value, password.value));
    await router.push(intendedPath(route.query.redirect));
  });

/** Runs the fake SSO flow with the chosen NIP, so no password is needed. */
const loginDemo = (account: DemoAccount) =>
  run(async () => {
    demoNip.value = account.nip;
    try {
      const { url } = await apiGet<{ url: string }>('auth/sso/redirect');
      const state = new URL(url, window.location.origin).searchParams.get('state') ?? '';
      flash.show('success', await auth.loginSso(state, account.nip));
      await router.push(intendedPath(route.query.redirect));
    } finally {
      demoNip.value = null;
    }
  });
</script>

<template>
  <div class="auth-page">
    <header class="auth-topbar">
      <RouterLink :to="{ name: 'login' }" class="auth-brand">
        <img src="/images/bps_logo.svg" alt="Badan Pusat Statistik" class="auth-brand-logo" />
      </RouterLink>
      <div class="auth-topbar-right">
        <div class="auth-topbar-title">SIGMA JF</div>
        <div class="auth-topbar-sub">Biro SDM - BPS</div>
      </div>
      <ThemeToggle />
    </header>

    <main class="auth-main">
      <div class="auth-card">
        <div class="auth-aside">
          <img src="/images/bps_emblem_stacked.svg" alt="Logo Resmi BPS RI" class="auth-emblem" />
          <div class="hero-badge">Selamat Datang</div>
          <h1 class="auth-heading">di Portal Pembinaan <span>SIGMA JF</span></h1>
          <p class="auth-desc">
            Bersama membina, mengembangkan, dan mewujudkan ASN yang profesional.
          </p>
        </div>

        <div class="auth-body">
          <h2 class="auth-title">
            {{
              localEnabled
                ? 'Silahkan Masukkan NIP dan Password Anda'
                : 'Silahkan Masuk dengan Akun SSO BPS'
            }}
          </h2>

          <AppAlert v-if="notice" :type="notice.type">{{ notice.message }}</AppAlert>

          <button
            type="button"
            class="btn btn--primary btn--block btn--lg"
            data-action="login-sso"
            :aria-busy="busy || undefined"
            @click="loginSso"
          >
            <AppIcon name="shield" />
            <span>LOGIN SSO</span>
          </button>

          <template v-if="localEnabled">
            <div class="auth-divider" aria-hidden="true"></div>
            <form id="loginForm" @submit.prevent="loginLocal">
              <div class="field">
                <label class="sr-only" for="nipInput">Masukkan NIP Anda</label>
                <input
                  id="nipInput"
                  v-model="nip"
                  type="text"
                  name="nip"
                  placeholder="Masukkan NIP Anda"
                  required
                  autocomplete="username"
                  inputmode="numeric"
                  :aria-invalid="notice?.type === 'error' || undefined"
                />
              </div>
              <div class="field">
                <label class="sr-only" for="passwordInput">Masukkan Password Anda</label>
                <div class="password-wrap">
                  <input
                    id="passwordInput"
                    v-model="password"
                    :type="showPassword ? 'text' : 'password'"
                    name="password"
                    placeholder="Masukkan Password Anda"
                    required
                    autocomplete="current-password"
                  />
                  <button
                    type="button"
                    class="password-toggle"
                    title="Lihat Password"
                    aria-label="Lihat Password"
                    :aria-pressed="showPassword"
                    aria-controls="passwordInput"
                    @click="showPassword = !showPassword"
                  >
                    <AppIcon name="eye" />
                  </button>
                </div>
              </div>
              <button type="submit" class="btn btn--secondary btn--block" :disabled="busy">
                LOGIN
              </button>
            </form>
          </template>
        </div>
      </div>

      <section
        v-if="demoAccounts.length"
        class="auth-demo"
        data-section="demo-accounts"
        aria-labelledby="demoTitle"
      >
        <div class="auth-demo-head">
          <div>
            <h2 id="demoTitle" class="auth-title">Masuk dengan Akun Demo</h2>
            <p class="auth-desc">
              Pilih role, lalu klik akun untuk masuk tanpa password. Hanya tersedia di mode simulasi
              SSO (lokal). Semua data fiktif.
            </p>
          </div>
          <span class="status-badge" data-status="perbaikan">Mode demo</span>
        </div>

        <div class="auth-demo-roles" role="tablist" aria-label="Role akun demo">
          <button
            v-for="r in demoRoles"
            :key="r.role"
            type="button"
            role="tab"
            class="auth-demo-role"
            :aria-selected="demoRole === r.role"
            :data-role="r.role"
            @click="demoRole = r.role"
          >
            {{ r.label }}
          </button>
        </div>

        <ul class="auth-demo-list" role="tabpanel">
          <li v-for="a in demoShown" :key="a.nip">
            <button
              type="button"
              class="auth-demo-account"
              data-action="login-demo"
              :data-nip="a.nip"
              :disabled="busy"
              :aria-busy="demoNip === a.nip || undefined"
              @click="loginDemo(a)"
            >
              <span class="auth-demo-avatar" aria-hidden="true">
                <AppIcon name="user" />
              </span>
              <span class="auth-demo-info">
                <span class="auth-demo-name">{{ a.name }}</span>
                <span class="auth-demo-meta">{{ a.jabatan ?? a.roleLabel }}</span>
                <span class="auth-demo-meta">{{ a.unitKerja ?? 'Tanpa unit kerja' }}</span>
                <span class="auth-demo-nip">NIP {{ a.nip }}</span>
              </span>
              <span class="auth-demo-go" aria-hidden="true">
                <AppIcon name="chevron-right" />
              </span>
              <span class="sr-only">{{ demoNip === a.nip ? 'Sedang masuk' : 'Masuk' }}</span>
            </button>
          </li>
        </ul>
      </section>
    </main>

    <footer class="auth-footer">2026 – Tim Pembinaan JF BPS RI</footer>
  </div>
</template>
