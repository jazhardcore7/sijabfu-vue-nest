<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue';
import { useRoute, type LocationQueryRaw } from 'vue-router';
import type { MonitoringData } from '../api/staff';
import { useListPath, usePageData } from '../api/usePageData';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import ListFilterBar from '../components/ListFilterBar.vue';
import MonitoringCard from '../components/MonitoringCard.vue';
import PageState from '../components/PageState.vue';
import PaginationNav from '../components/PaginationNav.vue';
import { useAuthStore } from '../stores/auth';
import { useFlashStore, type Flash } from '../stores/flash';

const route = useRoute();
/** Stage 3: Pimpinan reads only. */
const bacaSaja = useAuthStore().user?.role === 'pimpinan';
const { data, error, load } = usePageData<MonitoringData>(useListPath('monitoring'));

const notice = ref<Flash | null>(useFlashStore().take());
const alerts = useTemplateRef('alerts');

/** The cards with counts are links that keep the other filters. */
function statusQuery(status?: string): LocationQueryRaw {
  const { q, satker, provinsi } = route.query;
  return { status, q, satker, provinsi };
}

/** The result gets the focus, so it is announced and in view; the card may have left the list. */
async function done(result: { type: 'success' | 'error'; message: string; refresh: boolean }) {
  if (result.refresh) await load();
  notice.value = result;
  await nextTick();
  alerts.value?.focus();
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="bar-chart" /> Monitoring Progress UKOM</h1>
      <p class="page-header-desc">
        <template v-if="bacaSaja">Pantau progres setiap pegawai.</template>
        <template v-else>
          Pantau progres setiap pegawai, terbitkan surat usulan, dan unggah sertifikat hasil UKOM.
        </template>
        Perubahan status mengikuti alur Verifikasi → Disetujui → Ditetapkan → Selesai.
      </p>
    </div>

    <nav v-if="data && !error" class="stats-grid" aria-label="Filter status">
      <RouterLink
        :to="{ query: statusQuery() }"
        class="stat stat-card"
        :class="{ 'active-filter': !route.query.status }"
        :aria-current="!route.query.status ? 'true' : undefined"
        data-stat="total"
      >
        <span class="stat-label">Total Usulan</span>
        <div class="stat-count">{{ data.counts.total }}</div>
        <span class="stat-sub">Seluruh usulan terkirim</span>
      </RouterLink>
      <RouterLink
        v-for="{ value, label } in data.filters.status"
        :key="value"
        :to="{ query: statusQuery(value) }"
        class="stat stat-card"
        :class="{ 'active-filter': route.query.status === value }"
        :aria-current="route.query.status === value ? 'true' : undefined"
        :data-stat="value"
        :data-status="value"
      >
        <span class="stat-label"><span class="stat-dot" aria-hidden="true"></span>{{ label }}</span>
        <div class="stat-count">{{ data.counts[value as keyof typeof data.counts] }}</div>
        <span class="stat-sub">Usulan</span>
      </RouterLink>
    </nav>

    <div ref="alerts" tabindex="-1" class="mon-alerts">
      <AppAlert v-if="notice" :type="notice.type" :data-section="`notice-${notice.type}`">
        {{ notice.message }}
      </AppAlert>
      <PageState :error="error" :loading="!data" @retry="load" />
    </div>

    <div class="stack">
      <ListFilterBar
        v-if="data"
        class="card filter-bar--card"
        :filters="data.filters"
        prefix="mon"
        apply-label="Terapkan Filter"
        reset-label="Reset Filter"
      />

      <template v-if="data && !error">
        <MonitoringCard v-for="item in data.data" :key="item.id" :item="item" @done="done" />
        <div v-if="data.data.length === 0" class="card">
          <EmptyState title="Tidak ada usulan ditemukan">
            Sesuaikan filter pencarian atau tunggu usulan baru dari pegawai.
          </EmptyState>
        </div>
        <PaginationNav :meta="data.meta" />
      </template>
    </div>

    <footer class="page-footer">
      Copyright &copy; 2026 Badan Pusat Statistik RI — Tim Pembinaan JF (SIGMA JF)
    </footer>
  </div>
</template>

<style scoped>
/* Stays below the sticky navbar when the result gets the focus */
.mon-alerts {
  scroll-margin-top: 96px;
}
/* Cards as on the dashboard: no thick top accent, the status shows as a dot */
.stats-grid .stat-card {
  padding: var(--sp-4) var(--sp-5);
  border-top: 1px solid var(--c-border);
  border-radius: var(--r-xl);
  box-shadow: var(--sh-1);
}
.stats-grid .stat-card.active-filter {
  border-color: var(--c-primary);
}
</style>
