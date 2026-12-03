<script setup lang="ts">
import type { SatkerFormData } from '../api/satker';
import { usePageData, useRoutePath } from '../api/usePageData';
import SatkerUsulanForm from '../components/SatkerUsulanForm.vue';

/** One proposal submitted by this Admin Satker (FR-SATKER-11, FR-SATKER-12). */
const { data, error, load } = usePageData<SatkerFormData>(
  useRoutePath(({ params }) => `satker/usulan/${String(params.id)}`),
  { notFoundPage: true },
);
</script>

<template>
  <SatkerUsulanForm :data="data" :error="error" :reload="load" />
</template>
