<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../components/AppIcon.vue';
import { INTENDED_KEY, intendedPath } from '../router/intended';
import { useAuthStore } from '../stores/auth';
import { useFlashStore } from '../stores/flash';

const auth = useAuthStore();
const flash = useFlashStore();
const route = useRoute();
const router = useRouter();

const nip = ref('');
const busy = ref(false);

/** The state works once, so a refusal goes back to the login page, as in the Laravel app. */
async function submit() {
  if (busy.value) return;
  busy.value = true;
  try {
    const state = typeof route.query.state === 'string' ? route.query.state : '';
    flash.show('success', await auth.loginSso(state, nip.value));
    const target = intendedPath(sessionStorage.getItem(INTENDED_KEY));
    sessionStorage.removeItem(INTENDED_KEY);
    await router.push(target);
  } catch (error) {
    flash.show('error', error instanceof Error ? error.message : String(error));
    await router.push({ name: 'login' });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="auth-page">
    <main class="auth-main">
      <div class="card auth-sso-card" data-section="sso-fake">
        <div class="card-body">
          <span class="status-badge" data-status="perbaikan">
            Mode simulasi SSO (driver fake, hanya lokal)
          </span>
          <h1 class="auth-title">Login SSO BPS</h1>
          <p class="auth-desc">
            Halaman ini menggantikan penyedia SSO selama endpoint SSO asli belum tersedia. Masukkan
            NIP yang terdaftar.
          </p>
          <form @submit.prevent="submit">
            <div class="field">
              <label class="field-label" for="nip">NIP</label>
              <input
                id="nip"
                v-model="nip"
                type="text"
                name="nip"
                required
                autofocus
                autocomplete="off"
                inputmode="numeric"
              />
            </div>
            <button type="submit" class="btn btn--primary btn--block" :disabled="busy">
              Masuk dengan SSO
            </button>
          </form>
          <RouterLink :to="{ name: 'login' }" class="link-back auth-back">
            <AppIcon name="arrow-left" /> Kembali ke halaman login
          </RouterLink>
        </div>
      </div>
    </main>
  </div>
</template>
