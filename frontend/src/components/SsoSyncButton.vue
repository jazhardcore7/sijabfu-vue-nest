<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { ApiError, apiPost } from '../api/http';
import { useFlashStore } from '../stores/flash';
import AppAlert from './AppAlert.vue';
import AppIcon from './AppIcon.vue';
import ModalDialog from './ModalDialog.vue';

/** "Sinkronkan" with confirmation (FR-DASH-5). The page of the sync shows the result. */
defineOptions({ inheritAttrs: false });

const router = useRouter();
const flash = useFlashStore();
const confirming = ref(false);
const running = ref(false);
const error = ref<string | null>(null);

async function run() {
  if (running.value) return;
  running.value = true;
  error.value = null;
  try {
    const { message } = await apiPost<{ message: string }>('admin/sso-sync');
    flash.show('success', message);
    await router.push({ name: 'admin.sso-sync' });
  } catch (reason) {
    // The route arrives with Phase 9
    const missing = reason instanceof ApiError && reason.status === 404;
    error.value = missing
      ? 'Sinkronisasi belum tersedia.'
      : reason instanceof Error
        ? reason.message
        : String(reason);
  } finally {
    running.value = false;
    confirming.value = false;
  }
}
</script>

<template>
  <AppAlert v-if="error" type="error" class="dash-alert" data-section="sync-error">
    {{ error }}
  </AppAlert>
  <button type="button" v-bind="$attrs" data-action="sinkronkan" @click="confirming = true">
    <AppIcon name="refresh" /> Sinkronkan
  </button>
  <ModalDialog v-model:open="confirming" title="Sinkronisasi Data SSO">
    Jalankan sinkronisasi data SSO sekarang?
    <template #footer>
      <button type="button" class="btn btn--secondary" @click="confirming = false">Batal</button>
      <button
        type="button"
        class="btn btn--primary"
        data-action="sinkronkan-ya"
        :disabled="running"
        @click="run"
      >
        Sinkronkan
      </button>
    </template>
  </ModalDialog>
</template>
