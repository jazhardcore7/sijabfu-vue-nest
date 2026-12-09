<script setup lang="ts">
import { usePageData, useRoutePath } from '../api/usePageData';
import type { PelacakanData } from '../api/usulan';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import PageState from '../components/PageState.vue';
import UsulanTracker from '../components/UsulanTracker.vue';
import { useFlashStore } from '../stores/flash';

/** Tracker of one sent proposal of the pegawai (PRD 5.4). */
const notice = useFlashStore().take();
const { data, error, load } = usePageData<PelacakanData>(
  useRoutePath(({ params }) => `pelacakan/${String(params.id)}`),
  { notFoundPage: true },
);
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title">
        <AppIcon name="activity" />
        {{
          data ? `Pelacakan Status: ${data.detail.usulan.jabatanFungsional}` : 'Pelacakan Status'
        }}
      </h1>
      <p class="page-header-desc">
        <RouterLink :to="{ name: 'pelacakan-status' }">Kembali ke daftar usulan</RouterLink>
      </p>
    </div>

    <AppAlert v-if="notice" :type="notice.type">{{ notice.message }}</AppAlert>
    <PageState :error="error" :loading="!data" @retry="load" />
    <UsulanTracker
      v-if="data"
      :detail="data.detail"
      :fix-route="
        data.canFix ? { name: 'pengajuan.edit', params: { id: data.detail.usulan.id } } : undefined
      "
    />
  </div>
</template>
