<script setup lang="ts">
import type { SatkerDashboardData } from '../api/dashboard';
import { useAuthStore } from '../stores/auth';
import AppAlert from './AppAlert.vue';
import AppIcon from './AppIcon.vue';
import BarChart from './BarChart.vue';
import EmptyState from './EmptyState.vue';
import LatestNotifications from './LatestNotifications.vue';
import StatusBadge from './StatusBadge.vue';

/** FR-SATKER-5, FR-SATKER-15: only proposals this Admin submitted. */
defineProps<{ data: SatkerDashboardData }>();

const auth = useAuthStore();

function action(status: string | null): { name: string; label: string } {
  if (status === null) return { name: 'satker.pengajuan.edit', label: 'Lengkapi draf' };
  if (status === 'perbaikan') return { name: 'satker.pengajuan.edit', label: 'Perbaiki' };
  return { name: 'satker.pelacakan.show', label: 'Lihat status' };
}
</script>

<template>
  <div>
    <div class="page-header" data-section="dashboard-admin-satker">
      <h1 class="page-header-title">
        <AppIcon name="dashboard" /> Dashboard Admin Satuan Kerja Provinsi
      </h1>
      <p class="page-header-desc">
        Selamat datang, {{ auth.user?.name }}. Cakupan:
        {{ data.satkerLabel + (data.provinsi ? ` - Provinsi ${data.provinsi}` : '') }}. Ringkasan
        ini hanya berisi usulan yang Anda ajukan.
      </p>
    </div>

    <div class="stack">
      <AppAlert v-if="!data.provinsi" type="warning" data-section="provinsi-kosong">
        Provinsi akun Anda belum diisi. Hubungi Super Admin agar Anda dapat mengajukan usulan untuk
        pegawai.
      </AppAlert>

      <div class="stats-grid" data-section="ringkasan-status">
        <div class="stat stat-card" data-stat="total">
          <span class="stat-label">Total Usulan</span>
          <div class="stat-count">{{ data.total }}</div>
          <span class="stat-sub">Usulan terkirim oleh Anda</span>
        </div>
        <div
          v-for="{ key, label, value } in data.perStatus"
          :key="label"
          class="stat stat-card"
          :data-status="key"
          :data-stat="key"
        >
          <span class="stat-label">{{ label }}</span>
          <div class="stat-count">{{ value }}</div>
        </div>
        <div class="stat stat-card" data-stat="draf">
          <span class="stat-label">Draf</span>
          <div class="stat-count">{{ data.draf }}</div>
          <span class="stat-sub">Belum dikirim</span>
        </div>
      </div>

      <div class="dash-grid" data-section="dashboard-grafik-satker">
        <BarChart
          chart-id="satker-per-status"
          title="Usulan Anda per Status"
          :bars="data.perStatus"
        />
      </div>

      <div class="dash-grid dash-grid--spaced">
        <div class="card card--flush" data-section="usulan-dalam-proses">
          <div class="card-header">
            <h2 class="card-title"><AppIcon name="activity" /> Usulan dalam Proses</h2>
          </div>
          <EmptyState
            v-if="data.dalamProses.length === 0"
            icon="file-plus"
            title="Belum ada usulan yang Anda ajukan."
          />
          <div v-else class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Pegawai</th>
                  <th>Jenis Usulan</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in data.dalamProses" :key="item.id" :data-usulan="item.id">
                  <td>
                    <div class="cell-strong">{{ item.namaLengkap }}</div>
                    <div class="cell-sub">NIP {{ item.nip }}</div>
                  </td>
                  <td class="cell-sub">{{ item.jenisUsulan }}</td>
                  <td>
                    <StatusBadge :status="item.statusKey" :label="item.statusLabel" />
                    <div>
                      <RouterLink
                        :to="{ name: action(item.statusKey).name, params: { id: item.id } }"
                        class="cell-sub"
                        :aria-label="`${action(item.statusKey).label}: ${item.namaLengkap}`"
                      >
                        {{ action(item.statusKey).label }}
                      </RouterLink>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <LatestNotifications :items="data.notifications" />
      </div>
    </div>
  </div>
</template>
