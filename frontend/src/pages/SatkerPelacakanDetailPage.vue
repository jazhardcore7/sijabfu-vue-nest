<script setup lang="ts">
import { usePageData, useRoutePath } from '../api/usePageData';
import type { TrackerData } from '../api/usulan';
import AppIcon from '../components/AppIcon.vue';
import PageState from '../components/PageState.vue';
import UsulanTracker from '../components/UsulanTracker.vue';

/** Tracker of one proposal this Admin Satker submitted (FR-SATKER-14). */
const { data, error, load } = usePageData<TrackerData>(
  useRoutePath(({ params }) => `satker/pelacakan/${String(params.id)}`),
  { notFoundPage: true },
);
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title">
        <AppIcon name="activity" />
        {{ data ? `Pelacakan Status: ${data.usulan.namaLengkap}` : 'Pelacakan Status' }}
      </h1>
      <p class="page-header-desc">
        <RouterLink :to="{ name: 'satker.pelacakan.index' }">Kembali ke daftar usulan</RouterLink>
      </p>
    </div>

    <PageState :error="error" :loading="!data" @retry="load" />
    <UsulanTracker
      v-if="data"
      :detail="data"
      :fix-route="{ name: 'satker.pengajuan.edit', params: { id: data.usulan.id } }"
    />
  </div>
</template>
