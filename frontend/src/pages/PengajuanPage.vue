<script setup lang="ts">
import { useRouter } from 'vue-router';
import { usePageData } from '../api/usePageData';
import type { PengajuanData } from '../api/usulan';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import PageState from '../components/PageState.vue';
import UsulanForm from '../components/UsulanForm.vue';
import { useFlashStore } from '../stores/flash';

const URLS = {
  store: 'pengajuan',
  resubmit: 'pengajuan/kirim-ulang',
  sync: 'pengajuan/sinkron',
};
const DIAJUKAN_ADMIN =
  'Usulan ini diajukan oleh Admin Satuan Kerja Provinsi. Anda dapat memantau progresnya di menu Pelacakan Status.';

const flash = useFlashStore();
const router = useRouter();
const notice = flash.take();
const { data, error, load } = usePageData<PengajuanData>('pengajuan');

async function sent(message: string) {
  flash.show('success', message);
  await router.push({ name: 'pelacakan-status' });
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="file-plus" /> Pengajuan Usulan</h1>
      <p class="page-header-desc">
        Entri data, upload berkas persyaratan, lalu kirim usulan jabatan fungsional Anda
      </p>
    </div>

    <div v-if="notice" class="fu-wrapper">
      <AppAlert :type="notice.type">{{ notice.message }}</AppAlert>
    </div>
    <PageState :error="error" :loading="!data" @retry="load" />
    <UsulanForm
      v-if="data"
      :data="data"
      :reload="load"
      :urls="URLS"
      identity-subtitle="Identitas diambil dari akun Anda; lengkapi data usulan"
      :tracker-route="{ name: 'pelacakan-status' }"
      :readonly-notice="data.submittedByOther ? DIAJUKAN_ADMIN : undefined"
      :previous-selesai="data.previousSelesai"
      @sent="sent"
    />
  </div>
</template>
