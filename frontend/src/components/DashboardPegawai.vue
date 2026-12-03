<script setup lang="ts">
import { computed } from 'vue';
import type { PegawaiDashboardData } from '../api/dashboard';
import { useAuthStore } from '../stores/auth';
import AppIcon from './AppIcon.vue';
import EmptyState from './EmptyState.vue';
import type { IconName } from './icons';
import LatestNotifications from './LatestNotifications.vue';
import StatusBadge from './StatusBadge.vue';
import TrackerSteps from './TrackerSteps.vue';

/** FR-DASH-3 */
defineProps<{ data: PegawaiDashboardData }>();

const auth = useAuthStore();
const canSubmit = computed(() => auth.user?.canSubmitUsulan === true);

/** Placeholder figures of the Laravel app (PRD 13.9). */
const STATS = [
  ['Pejabat Fungsional', '500+'],
  ['Jabatan Fungsional', '33'],
  ['Layanan Tersedia', '5'],
  ['Tahun Aktif', '2026'],
];

interface Service {
  route: string;
  icon: IconName;
  title: string;
  desc: string;
  action: string;
}
const SERVICES: Service[] = [
  {
    route: 'alur-layanan',
    icon: 'route',
    title: 'Alur Layanan',
    desc: 'Panduan step-by-step proses pengusulan Jabatan Fungsional dari awal hingga terbitnya SK Pengangkatan.',
    action: 'Lihat Alur',
  },
  {
    route: 'pengajuan',
    icon: 'file-plus',
    title: 'Form Usulan',
    desc: 'Formulir pengajuan resmi Jabatan Fungsional secara online. Isi dan kirim dokumen usulan Anda dengan mudah.',
    action: 'Isi Formulir',
  },
  {
    route: 'pelacakan-status',
    icon: 'activity',
    title: 'Progress Berkas',
    desc: 'Pantau posisi berkas usulan jabatan fungsional Anda secara real-time dari tahap pengusulan hingga selesai.',
    action: 'Pantau Berkas',
  },
  {
    route: 'regulasi',
    icon: 'book',
    title: 'Regulasi',
    desc: 'Kumpulan peraturan dan regulasi Jabatan Fungsional, termasuk Perka BPS, PermenPAN-RB, dan peraturan BKN.',
    action: 'Lihat Regulasi',
  },
  {
    route: 'tim-kerja',
    icon: 'users',
    title: 'Tim Kerja',
    desc: 'Profil lengkap Tim Pembinaan JF BPS RI Pusat beserta bidang tanggung jawab masing-masing.',
    action: 'Lihat Tim',
  },
];
const services = computed(() =>
  SERVICES.filter(({ route }) => route !== 'pengajuan' || canSubmit.value),
);
</script>

<template>
  <div>
    <section class="dash-wrap" data-section="dashboard-pegawai">
      <div class="dash-grid">
        <div class="dash-card dash-span-2" data-section="progres-usulan">
          <h2 class="dash-card-title"><AppIcon name="activity" /> Progres Usulan Saya</h2>
          <template v-if="data.usulan">
            <TrackerSteps class="dash-tracker" :steps="data.usulan.stages" />
            <div
              class="progress"
              role="progressbar"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-valuenow="data.usulan.progress"
              aria-label="Progres usulan"
            >
              <div class="progress-fill" :style="{ width: `${data.usulan.progress}%` }"></div>
            </div>
            <div class="dash-muted dash-persen" :data-persen="data.usulan.progress">
              {{ data.usulan.progress }}% selesai
            </div>
          </template>
          <EmptyState
            v-else
            icon="file-plus"
            title="Belum ada usulan"
            data-section="belum-ada-usulan"
          >
            {{
              canSubmit
                ? 'Belum ada usulan yang dikirim.'
                : 'Usulan Anda diajukan oleh Admin Satuan Kerja.'
            }}
            <template #action>
              <RouterLink
                v-if="canSubmit"
                :to="{ name: 'pengajuan' }"
                class="btn btn--primary btn--sm"
              >
                Ajukan usulan
              </RouterLink>
            </template>
          </EmptyState>
        </div>

        <div class="dash-card" data-section="ringkasan-status">
          <h2 class="dash-card-title"><AppIcon name="file-text" /> Ringkasan Status</h2>
          <template v-if="data.usulan">
            <dl class="dash-kv">
              <dt>Status</dt>
              <dd>
                <StatusBadge :status="data.usulan.statusKey" :label="data.usulan.statusLabel" />
              </dd>
              <dt>Hasil verifikasi</dt>
              <dd>
                <strong>{{ data.usulan.hasilVerifikasi?.toUpperCase() ?? '-' }}</strong>
              </dd>
              <dt>Jenis usulan</dt>
              <dd>
                <strong>{{ data.usulan.jenisUsulan }}</strong>
              </dd>
            </dl>
            <div v-if="data.usulan.catatan" class="dash-note">
              Catatan: {{ data.usulan.catatan }}
            </div>
            <RouterLink :to="{ name: 'pelacakan-status' }" class="link-arrow">
              Lihat Pelacakan Status <AppIcon name="chevron-right" />
            </RouterLink>
          </template>
          <div v-else class="dash-muted">-</div>
        </div>

        <LatestNotifications :items="data.notifications" />
      </div>
    </section>

    <section class="hero-section">
      <div class="hero-inner">
        <div class="hero-text">
          <div class="hero-badge"><AppIcon name="shield" /> BPS Republik Indonesia</div>
          <h1 class="hero-title">Portal Layanan <span>SIGMA JF</span> BPS RI Pusat</h1>
          <p class="hero-desc">
            Selamat datang di SIGMA JF Badan Pusat Statistik Republik Indonesia. Kami hadir untuk
            memudahkan proses pengusulan, pembinaan, dan pengembangan Jabatan Fungsional di
            lingkungan BPS RI.
          </p>
        </div>
        <dl class="hero-stats">
          <div v-for="[label, value] in STATS" :key="label" class="hero-stat">
            <dt class="hero-stat-label">{{ label }}</dt>
            <dd class="hero-stat-number">{{ value }}</dd>
          </div>
        </dl>
      </div>
    </section>

    <section class="cards-section" aria-labelledby="modul-layanan-title">
      <div class="section-header">
        <div class="section-label"><AppIcon name="dashboard" /> Layanan Kami</div>
        <h2 id="modul-layanan-title" class="section-title">5 Modul Layanan Utama</h2>
        <p class="section-desc">
          Pilih layanan yang Anda butuhkan untuk memulai proses pengusulan dan pembinaan jabatan
          fungsional
        </p>
      </div>
      <div class="service-grid">
        <RouterLink
          v-for="service in services"
          :key="service.route"
          :to="{ name: service.route }"
          class="service-card"
          :data-service="service.route"
        >
          <div class="card-icon-wrapper"><AppIcon :name="service.icon" /></div>
          <div class="card-content">
            <div class="card-title">{{ service.title }}</div>
            <div class="card-desc">{{ service.desc }}</div>
          </div>
          <div class="card-arrow">{{ service.action }} <AppIcon name="chevron-right" /></div>
        </RouterLink>
      </div>
    </section>

    <footer class="landing-footer">
      <div class="footer-logo">
        <span class="footer-logo-icon">BPS</span>
        <span>Badan Pusat Statistik Republik Indonesia</span>
      </div>
      <div class="footer-copyright">
        Copyright &copy; 2026 Badan Pusat Statistik RI<br />
        Tim Pembinaan JF
      </div>
    </footer>
  </div>
</template>

<style scoped>
.dash-note {
  overflow-wrap: anywhere;
}
</style>
