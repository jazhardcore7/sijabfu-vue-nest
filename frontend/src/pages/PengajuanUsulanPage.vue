<script setup lang="ts">
import { usePageData, useRoutePath } from '../api/usePageData';
import type { PengajuanData } from '../api/usulan';
import PengajuanForm from '../components/PengajuanForm.vue';

/** One proposal of the pegawai (FR-PU-5, FR-PU-6). */
const { data, error, load } = usePageData<PengajuanData>(
  useRoutePath(({ params }) => `pengajuan/${String(params.id)}`),
  { notFoundPage: true },
);
</script>

<template>
  <PengajuanForm :data="data" :error="error" :reload="load" />
</template>
