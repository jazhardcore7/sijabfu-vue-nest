<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { apiGet } from '../api/http';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import ThemeToggle from '../components/ThemeToggle.vue';
import { INTENDED_KEY, intendedPath } from '../router/intended';
import { useAuthStore } from '../stores/auth';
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
    </main>

    <footer class="auth-footer">2026 – Tim Pembinaan JF BPS RI</footer>
  </div>
</template>
