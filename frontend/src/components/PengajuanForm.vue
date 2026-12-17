<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import type { PengajuanData } from '../api/usulan';
import { useFlashStore } from '../stores/flash';
import AppIcon from './AppIcon.vue';
import PageState from './PageState.vue';
import UsulanForm from './UsulanForm.vue';

/** Form page of the pegawai, for a new proposal and for one of their own (FR-PU-1 to 6). */
const DIAJUKAN_ADMIN =
  'Usulan ini diajukan oleh Admin Satuan Kerja Provinsi. Anda dapat memantau progresnya di menu Pelacakan Status.';

const props = defineProps<{
  data: PengajuanData | null;
  error: string | null;
  reload: () => Promise<boolean>;
}>();

const router = useRouter();
const flash = useFlashStore();
const notice = flash.take();

const urls = computed(() => {
  const store = props.data?.id ? `pengajuan/${props.data.id}` : 'pengajuan';
  return { store, resubmit: `${store}/kirim-ulang`, sync: 'pengajuan/sinkron' };
});

async function sent(message: string) {
  flash.show('success', message);
  await router.push(
    props.data?.id
      ? { name: 'pelacakan-status.show', params: { id: props.data.id } }
      : { name: 'pelacakan-status' },
  );
}

/** The first save made the proposal: from now on it is edited by its id. */
async function created(
  id: number,
  { type, message }: { type: 'success' | 'error'; message: string },
) {
  flash.show(type, message);
  await router.replace({ name: 'pengajuan.edit', params: { id } });
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title">
        <AppIcon name="file-plus" />
        {{ data?.id ? 'Pengajuan Usulan' : 'Usulan Baru' }}
      </h1>
      <p class="page-header-desc">
        Entri data, upload berkas persyaratan, lalu kirim usulan jabatan fungsional Anda.
        <RouterLink :to="{ name: 'pengajuan' }">Kembali ke daftar usulan</RouterLink>
      </p>
    </div>

    <PageState :error="error" :loading="!data" @retry="reload" />
    <UsulanForm
      v-if="data"
      :key="String(data.id)"
      :data="data"
      :reload="reload"
      :urls="urls"
      identity-subtitle="Identitas diambil dari akun Anda; lengkapi data usulan"
      :tracker-route="
        data.id && data.usulan?.statusKey
          ? { name: 'pelacakan-status.show', params: { id: data.id } }
          : { name: 'pelacakan-status' }
      "
      :readonly-notice="data.submittedByOther ? DIAJUKAN_ADMIN : undefined"
      :initial-notice="notice"
      :create-new="data.id === null"
      @sent="sent"
      @created="created"
    />
  </div>
</template>
