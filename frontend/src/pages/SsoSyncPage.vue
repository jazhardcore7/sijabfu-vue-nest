<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue';
import { useRouter } from 'vue-router';
import { useListPath, usePageData } from '../api/usePageData';
import type { SsoSyncData } from '../api/users';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import PageState from '../components/PageState.vue';
import PaginationNav from '../components/PaginationNav.vue';
import SsoSyncButton from '../components/SsoSyncButton.vue';
import { formatDateTime } from '../layouts/datetime';
import { useFlashStore, type Flash } from '../stores/flash';

/** FR-USR-2 */
const router = useRouter();
const { data, error, load } = usePageData<SsoSyncData>(useListPath('admin/sso-sync'));

const notice = ref<Flash | null>(useFlashStore().take());
const alerts = useTemplateRef('alerts');

/** The new run is on the first page. */
async function done(result: Flash) {
  await router.push({ query: {} });
  await load();
  notice.value = result;
  await nextTick();
  alerts.value?.focus();
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="refresh" /> Sinkronisasi Data SSO</h1>
      <p class="page-header-desc">
        Perbarui data user (nama, email, jabatan, unit kerja, satuan kerja) dari direktori SSO
        berdasarkan NIP. Role user tidak diubah.
      </p>
    </div>

    <div class="stack">
      <div ref="alerts" tabindex="-1" class="stack sync-alerts">
        <AppAlert v-if="notice" :type="notice.type" :data-section="`notice-${notice.type}`">
          {{ notice.message }}
        </AppAlert>
        <PageState :error="error" :loading="!data" @retry="load" />
      </div>

      <template v-if="data && !error">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title"><AppIcon name="refresh" /> Jalankan Sinkronisasi</h2>
            <span class="badge-muted">Driver: {{ data.driver }}</span>
          </div>
          <div class="card-body">
            <SsoSyncButton class="btn btn--primary" @done="done" />
          </div>
        </div>

        <div class="card card--flush">
          <div class="card-header">
            <h2 class="card-title"><AppIcon name="clock" /> Riwayat Sinkronisasi</h2>
          </div>
          <EmptyState
            v-if="data.data.length === 0"
            icon="clock"
            title="Belum pernah sinkronisasi."
          />
          <div v-else class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Mulai</th>
                  <th>Selesai</th>
                  <th class="num">Baru</th>
                  <th class="num">Diperbarui</th>
                  <th class="num">Gagal</th>
                  <th class="num">Tanpa Satker</th>
                  <th>Oleh</th>
                  <th>Error</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="log in data.data" :key="log.id" :data-log="log.id">
                  <td class="nowrap">{{ formatDateTime(log.startedAt) }}</td>
                  <td class="nowrap">
                    {{ log.finishedAt ? formatDateTime(log.finishedAt) : 'Belum selesai' }}
                  </td>
                  <td class="num">{{ log.createdCount }}</td>
                  <td class="num">{{ log.updatedCount }}</td>
                  <td class="num">
                    <span v-if="log.failedCount > 0" class="text-danger">
                      <AppIcon name="alert-circle" /> {{ log.failedCount }}
                    </span>
                    <template v-else>0</template>
                  </td>
                  <td class="num" :data-satker-missing="log.satkerMissingCount">
                    <RouterLink
                      v-if="log.satkerMissingCount > 0"
                      :to="{ name: 'admin.users', query: { satker: 'kosong' } }"
                      :aria-label="`${log.satkerMissingCount} user tanpa data satker, tampilkan`"
                    >
                      {{ log.satkerMissingCount }}
                    </RouterLink>
                    <template v-else>0</template>
                  </td>
                  <td class="cell-sub">{{ log.triggeredBy }}</td>
                  <td class="cell-sub cell-wrap">{{ log.error ?? '-' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <PaginationNav class="card-footer" :meta="data.meta" noun="proses" />
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
/* Stays below the sticky navbar when the result gets the focus */
.sync-alerts {
  scroll-margin-top: 96px;
}
</style>
