<script setup lang="ts">
import { usePageData } from '../api/usePageData';
import type { PengajuanData } from '../api/usulan';
import PengajuanForm from '../components/PengajuanForm.vue';

/** A new proposal of the pegawai; the first save gives it an id (FR-PU-6). */
const { data, error, load } = usePageData<PengajuanData>('pengajuan/baru');
</script>

<template>
  <PengajuanForm :data="data" :error="error" :reload="load" />
</template>
