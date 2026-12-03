<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { apiPost } from '../api/http';
import { useFlashStore, type Flash } from '../stores/flash';
import AppAlert from './AppAlert.vue';
import AppIcon from './AppIcon.vue';
import ModalDialog from './ModalDialog.vue';

/** "Sinkronkan" with confirmation (FR-DASH-5, FR-USR-2). The page of the sync shows the result. */
defineOptions({ inheritAttrs: false });
/** Only on the page of the sync itself. */
const emit = defineEmits<{ done: [Flash] }>();

const router = useRouter();
const flash = useFlashStore();
const confirming = ref(false);
const running = ref(false);
const error = ref<string | null>(null);

/** Esc must not hide a running request. */
function keepWhileRunning(event: Event) {
  if (running.value) event.preventDefault();
}

async function run() {
  if (running.value) return;
  running.value = true;
  error.value = null;
  try {
    const { ok, message } = await apiPost<{ ok: boolean; message: string }>('admin/sso-sync');
    const type = ok ? 'success' : 'error';
    if (router.currentRoute.value.name === 'admin.sso-sync') {
      emit('done', { type, message });
    } else {
      flash.show(type, message);
      await router.push({ name: 'admin.sso-sync' });
    }
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : String(reason);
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
  <ModalDialog v-model:open="confirming" title="Sinkronisasi Data SSO" @cancel="keepWhileRunning">
    Jalankan sinkronisasi data SSO sekarang?
    <template #footer>
      <button
        type="button"
        class="btn btn--secondary"
        :disabled="running"
        @click="confirming = false"
      >
        Batal
      </button>
      <button
        type="button"
        class="btn btn--primary"
        data-action="sinkronkan-ya"
        :disabled="running"
        :aria-busy="running"
        @click="run"
      >
        Sinkronkan
      </button>
    </template>
  </ModalDialog>
</template>
