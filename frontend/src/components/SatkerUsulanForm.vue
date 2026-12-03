<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import type { SatkerFormData } from '../api/satker';
import { useFlashStore } from '../stores/flash';
import AppIcon from './AppIcon.vue';
import PageState from './PageState.vue';
import UsulanForm from './UsulanForm.vue';

/** Form page of the Admin Satker, for a new proposal and for one of their own (FR-SATKER-8). */
const props = defineProps<{
  data: SatkerFormData | null;
  error: string | null;
  reload: () => Promise<boolean>;
}>();

const flash = useFlashStore();
const router = useRouter();
const notice = flash.take();

const urls = computed(() => {
  const store = props.data?.id ? `satker/usulan/${props.data.id}` : 'satker/usulan';
  return {
    store,
    resubmit: `${store}/kirim-ulang`,
    sync: `satker/pegawai/${props.data?.pegawaiId}/sinkron`,
  };
});

async function sent(message: string) {
  flash.show('success', message);
  await router.push({ name: 'satker.pengajuan.index' });
}

async function created(
  id: number,
  { type, message }: { type: 'success' | 'error'; message: string },
) {
  flash.show(type, message);
  await router.replace({ name: 'satker.pengajuan.edit', params: { id } });
}

async function outOfScope(message: string) {
  flash.show('warning', message);
  await router.push({ name: 'satker.pengajuan.pilih-pegawai' });
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title">
        <AppIcon name="file-plus" />
        {{ data ? `Pengajuan Usulan: ${data.identity.name}` : 'Pengajuan Usulan' }}
      </h1>
      <p class="page-header-desc">
        <template v-if="data">
          Diajukan oleh Admin Satuan Kerja Provinsi untuk {{ data.identity.name }} (NIP
          {{ data.identity.nip }}).
        </template>
        <RouterLink :to="{ name: 'satker.pengajuan.index' }">Kembali ke daftar usulan</RouterLink>
      </p>
    </div>

    <PageState :error="error" :loading="!data" @retry="reload" />
    <UsulanForm
      v-if="data"
      :key="`${data.pegawaiId}-${data.id}`"
      :data="data"
      :reload="reload"
      :urls="urls"
      identity-subtitle="Identitas diambil dari data pegawai yang diusulkan; lengkapi data usulan"
      :tracker-route="
        data.id
          ? { name: 'satker.pelacakan.show', params: { id: data.id } }
          : { name: 'satker.pelacakan.index' }
      "
      :initial-notice="notice"
      :create-for="data.id ? undefined : data.pegawaiId"
      @sent="sent"
      @created="created"
      @out-of-scope="outOfScope"
    />
  </div>
</template>
