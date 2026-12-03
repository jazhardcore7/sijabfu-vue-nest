<script setup lang="ts">
import type { StaffDashboardData } from '../api/dashboard';
import { formatDateTime } from '../layouts/datetime';
import AppIcon from './AppIcon.vue';
import BarChart from './BarChart.vue';
import EmptyState from './EmptyState.vue';
import PaginationNav from './PaginationNav.vue';
import SsoSyncCard from './SsoSyncCard.vue';
import { LINK_GROUPS, LINK_RESPONSE } from './staff-links';
import StatusBadge from './StatusBadge.vue';

/** FR-DASH-4, and FR-DASH-5 for a Super Admin. */
defineProps<{ data: StaffDashboardData }>();
</script>

<template>
  <div>
    <section class="hero-section staff-hero">
      <div class="hero-inner">
        <div class="hero-text">
          <div class="hero-badge"><AppIcon name="shield" /> Selamat Datang</div>
          <h1 class="hero-title">Admin Pembinaan <span>SIGMA JF</span></h1>
          <p class="hero-desc">
            Bersama membina, mengembangkan, dan mewujudkan ASN yang profesional.
          </p>
        </div>
        <div class="akses-cepat">
          <span class="akses-cepat-title"><AppIcon name="bell" /> Akses Cepat:</span>
          <a
            :href="LINK_RESPONSE"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn--secondary btn--sm"
          >
            RESPONSE <AppIcon name="link" /><span class="sr-only">(tab baru)</span>
          </a>
        </div>
      </div>
    </section>

    <section class="dash-wrap" data-section="dashboard-grafik">
      <h2 class="dash-section-title"><AppIcon name="bar-chart" /> Grafik Usulan</h2>
      <div class="dash-grid">
        <BarChart chart-id="per-status" title="Usulan per Status" :bars="data.charts.status" />
        <BarChart
          chart-id="per-jenis"
          title="Usulan per Jenis Usulan"
          :bars="data.charts.jenis"
          color="var(--c-primary)"
        />
        <BarChart
          chart-id="per-bulan"
          title="Usulan per Bulan (12 bulan terakhir)"
          :bars="data.charts.bulan"
          color="var(--c-primary)"
        />
      </div>
      <div v-if="data.superAdmin" class="dash-grid dash-grid--spaced">
        <SsoSyncCard :log="data.superAdmin.ssoSync" />
        <BarChart
          chart-id="user-per-role"
          title="User per Role"
          :bars="data.superAdmin.usersPerRole"
          color="var(--s-ditetapkan-bar)"
        />
      </div>
    </section>

    <section class="dash-wrap">
      <div class="dash-grid">
        <div v-for="group in LINK_GROUPS" :key="group.title" class="dash-card link-card">
          <h2 class="dash-card-title"><AppIcon :name="group.icon" /> {{ group.title }}</h2>
          <ul class="link-items-list">
            <li v-for="[title, url, desc] in group.items" :key="title">
              <a
                :href="url"
                target="_blank"
                rel="noopener noreferrer"
                class="link-item-row"
                :title="desc"
              >
                <span class="link-item-text">
                  {{ title }}<span class="sr-only"> (tab baru)</span>
                </span>
                <AppIcon name="chevron-right" />
              </a>
            </li>
          </ul>
          <div class="slot-placeholder">{{ group.placeholder }}</div>
        </div>
      </div>
    </section>

    <section id="daftar-usulan" class="dash-wrap usulan-section">
      <div class="card card--flush">
        <div class="card-header">
          <h2 class="card-title">
            <AppIcon name="file-text" /> Manajemen Status Usulan Jabatan Fungsional
          </h2>
          <span class="group-count">Total: {{ data.usulan.meta.total }} Pengajuan</span>
        </div>

        <EmptyState
          v-if="data.usulan.data.length === 0"
          title="Belum ada berkas usulan dari pegawai"
        >
          Usulan yang diajukan melalui portal Form Usulan akan otomatis muncul di sini.
        </EmptyState>
        <div v-else class="table-wrap">
          <table class="table usulan-table">
            <thead>
              <tr>
                <th class="col-no">No</th>
                <th>Pegawai &amp; Satker</th>
                <th>Jabatan &amp; Jenis Usulan</th>
                <th>Surat</th>
                <th>Status Alur Saat Ini</th>
                <th>Kelola Usulan</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, i) in data.usulan.data" :key="item.id" :data-usulan="item.id">
                <td class="cell-muted">
                  {{ (data.usulan.meta.page - 1) * data.usulan.meta.perPage + i + 1 }}
                </td>
                <td>
                  <div class="cell-strong">{{ item.namaLengkap }}</div>
                  <div class="cell-sub">NIP: {{ item.nip }}</div>
                  <div class="cell-sub">{{ item.satuanKerja }}</div>
                  <div class="cell-sub">{{ item.email }}</div>
                  <div class="cell-sub">Diajukan oleh: {{ item.diajukanOleh }}</div>
                </td>
                <td>
                  <div class="cell-strong">{{ item.jabatanFungsional }}</div>
                  <div class="cell-sub">{{ item.jenisUsulan }}</div>
                  <div class="cell-sub">Diajukan: {{ formatDateTime(item.submittedAt) }}</div>
                </td>
                <td>
                  <div class="cell-strong">No: {{ item.nomorSurat }}</div>
                  <div class="cell-sub cell-clip" :title="item.halSurat">
                    Hal: {{ item.halSurat }}
                  </div>
                </td>
                <td>
                  <StatusBadge :status="item.statusKey" :label="item.statusLabel" />
                  <div v-if="item.hasilVerifikasi" class="cell-sub">
                    Hasil verifikasi: <strong>{{ item.hasilVerifikasi.toUpperCase() }}</strong>
                  </div>
                  <div v-if="item.catatan" class="cell-note">
                    <strong>Catatan:</strong> {{ item.catatan }}
                  </div>
                </td>
                <td>
                  <div class="cell-actions">
                    <RouterLink
                      :to="{ name: 'verifikasi.show', params: { id: item.id } }"
                      class="btn btn--primary btn--sm"
                      :aria-label="`Verifikasi usulan ${item.namaLengkap}`"
                    >
                      <AppIcon name="search-check" /> Verifikasi
                    </RouterLink>
                    <RouterLink
                      :to="{ name: 'monitoring.index', query: { q: item.nip } }"
                      class="btn btn--secondary btn--sm"
                      :aria-label="`Kelola usulan ${item.namaLengkap}`"
                    >
                      <AppIcon name="pencil" /> Kelola
                    </RouterLink>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <PaginationNav class="card-footer" :meta="data.usulan.meta" />
      </div>
    </section>
  </div>
</template>

<style scoped>
.cell-note {
  overflow-wrap: anywhere;
}
</style>
