<script setup lang="ts">
import { usePageData } from '../api/usePageData';
import type { PelacakanData } from '../api/usulan';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import PageState from '../components/PageState.vue';
import UsulanTracker from '../components/UsulanTracker.vue';
import { useFlashStore } from '../stores/flash';

const notice = useFlashStore().take();
const { data, error, load } = usePageData<PelacakanData>('pelacakan');
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="activity" /> Pelacakan Status</h1>
      <p class="page-header-desc">
        Pantau status usulan, unduh surat usulan, dan lihat sertifikat UKOM Anda
      </p>
    </div>

    <AppAlert v-if="notice" :type="notice.type">{{ notice.message }}</AppAlert>
    <PageState :error="error" :loading="!data" @retry="load" />

    <UsulanTracker
      v-if="data?.detail"
      :detail="data.detail"
      :fix-route="data.canFix ? { name: 'pengajuan' } : undefined"
    />
    <div v-else-if="data" class="card" :data-empty="data.empty">
      <EmptyState
        :icon="data.empty === 'draft' ? 'file-text' : 'inbox'"
        :title="data.empty === 'draft' ? 'Usulan Belum Dikirim' : 'Belum Ada Usulan'"
      >
        <template v-if="data.empty === 'draft'">
          Anda memiliki draf usulan yang belum dikirim. Lengkapi berkas persyaratan lalu klik "Kirim
          Usulan".
        </template>
        <template v-else-if="data.empty === 'can_submit'">
          Anda belum mengajukan usulan jabatan fungsional. Silakan lakukan Pengajuan Usulan terlebih
          dahulu.
        </template>
        <template v-else>Belum ada usulan yang diajukan Admin Satuan Kerja untuk Anda.</template>
        <template #action>
          <RouterLink
            v-if="data.empty !== 'cannot_submit'"
            :to="{ name: 'pengajuan' }"
            class="btn btn--primary"
          >
            <AppIcon name="file-plus" /> Pengajuan Usulan
          </RouterLink>
        </template>
      </EmptyState>
    </div>
  </div>
</template>
