<script setup lang="ts">
import type { SsoSyncSummary } from '../api/dashboard';
import { formatDateTime } from '../layouts/datetime';
import AppAlert from './AppAlert.vue';
import AppIcon from './AppIcon.vue';
import SsoSyncButton from './SsoSyncButton.vue';

/** Last SSO sync run (FR-DASH-5). */
defineProps<{ log: SsoSyncSummary | null }>();
</script>

<template>
  <div class="dash-card" data-section="sso-sync-card">
    <h3 class="dash-card-title"><AppIcon name="refresh" /> Sinkronisasi Data SSO</h3>
    <template v-if="log">
      <dl class="dash-kv">
        <dt>Terakhir dijalankan</dt>
        <dd>
          <strong data-sso="started">{{ formatDateTime(log.startedAt) }}</strong>
        </dd>
        <dt>Selesai</dt>
        <dd>
          <strong data-sso="finished">{{
            log.finishedAt ? formatDateTime(log.finishedAt) : 'Belum selesai'
          }}</strong>
        </dd>
        <dt>User baru</dt>
        <dd>
          <strong data-sso="created">{{ log.createdCount }}</strong>
        </dd>
        <dt>User diperbarui</dt>
        <dd>
          <strong data-sso="updated">{{ log.updatedCount }}</strong>
        </dd>
        <dt>Gagal</dt>
        <dd>
          <strong data-sso="failed">{{ log.failedCount }}</strong>
        </dd>
      </dl>
      <AppAlert v-if="log.error" type="error" class="dash-alert sso-error" data-sso="error">
        Error: {{ log.error }}
      </AppAlert>
    </template>
    <div v-else class="dash-muted" data-sso="empty">Belum pernah sinkronisasi.</div>

    <SsoSyncButton class="dash-btn-sync" />
    <RouterLink :to="{ name: 'admin.sso-sync' }" class="link-arrow">
      Lihat riwayat sinkronisasi <AppIcon name="chevron-right" />
    </RouterLink>
  </div>
</template>

<style scoped>
.sso-error {
  overflow-wrap: anywhere;
}
</style>
