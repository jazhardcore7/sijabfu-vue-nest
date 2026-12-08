<script setup lang="ts">
import { computed } from 'vue';
import type { DashboardData } from '../api/dashboard';
import { useListPath, usePageData } from '../api/usePageData';
import AppAlert from '../components/AppAlert.vue';
import DashboardPegawai from '../components/DashboardPegawai.vue';
import DashboardSatker from '../components/DashboardSatker.vue';
import DashboardStaff from '../components/DashboardStaff.vue';
import DashboardTimJf from '../components/DashboardTimJf.vue';
import PageState from '../components/PageState.vue';
import { useFlashStore } from '../stores/flash';

/** One address for every role; the server decides which dashboard it is. */
const notice = useFlashStore().take();
const { data, error, load } = usePageData<DashboardData>(useListPath('dashboard'));
const hasMessage = computed(() => notice !== null || error.value !== null || !data.value);
</script>

<template>
  <div>
    <div v-if="hasMessage" class="stack dash-messages dash-wrap">
      <AppAlert v-if="notice" :type="notice.type">{{ notice.message }}</AppAlert>
      <PageState :error="error" :loading="!data" @retry="load" />
    </div>
    <template v-if="data && !error">
      <DashboardPegawai v-if="data.type === 'pegawai'" :data="data" />
      <DashboardSatker v-else-if="data.type === 'admin_satker'" :data="data" />
      <DashboardTimJf v-else-if="data.type === 'tim_jf'" :data="data" />
      <DashboardStaff v-else :data="data" />
    </template>
  </div>
</template>

<style scoped>
.dash-messages:not(.dash-wrap) {
  margin-bottom: var(--sp-4);
}
</style>
