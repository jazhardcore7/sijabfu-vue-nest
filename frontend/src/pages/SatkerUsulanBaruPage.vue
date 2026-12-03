<script setup lang="ts">
import type { SatkerFormData } from '../api/satker';
import { usePageData, useRoutePath } from '../api/usePageData';
import SatkerUsulanForm from '../components/SatkerUsulanForm.vue';

/** New proposal for a picked pegawai; back to the picker when there is an active one (FR-SATKER-9). */
const { data, error, load } = usePageData<SatkerFormData>(
  useRoutePath(({ params }) => `satker/pegawai/${String(params.pegawaiId)}`),
  { notFoundPage: true, refusedRoute: { name: 'satker.pengajuan.pilih-pegawai' } },
);
</script>

<template>
  <SatkerUsulanForm :data="data" :error="error" :reload="load" />
</template>
