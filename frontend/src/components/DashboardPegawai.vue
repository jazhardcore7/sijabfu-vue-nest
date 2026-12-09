<script setup lang="ts">
import { computed } from 'vue';
import { formatAngkaKredit } from '../api/angka-kredit';
import type { PegawaiDashboardData } from '../api/dashboard';
import type { StatusKey } from '../api/usulan';
import { formatDate, formatDateTime } from '../layouts/datetime';
import { useAuthStore } from '../stores/auth';
import AppIcon from './AppIcon.vue';
import EmptyState from './EmptyState.vue';
import StatusBadge from './StatusBadge.vue';

/** FR-DASH-3 */
const props = defineProps<{ data: PegawaiDashboardData }>();

const auth = useAuthStore();
/** Pegawai Pusat; Daerah follow the proposal their Admin Satker submits (FR-SATKER-6). */
const canSubmit = computed(() => auth.user?.canSubmitUsulan === true);

const STAGE_LABELS: Record<string, string> = {
  verifikasi: 'Verifikasi',
  disetujui: 'Disetujui',
  ditetapkan: 'Ditetapkan',
  selesai: 'Selesai',
};
const STATE_TEXT = {
  done: 'Selesai',
  active: 'Sedang diproses',
  perbaikan: 'Perlu perbaikan',
  pending: 'Belum mulai',
};
const BADGE: Record<StatusKey, string> = {
  verifikasi: 'Sedang: Verifikasi',
  perbaikan: 'Sedang: Perbaikan',
  disetujui: 'Sedang: Disetujui',
  ditetapkan: 'Sedang: Ditetapkan',
  selesai: 'Selesai',
};

/** "2 Des 2026" */
const tanggal = (iso: string) => formatDate(iso).replace(/^0/, '');
/** "2 Des 2026 · 08:45" */
const waktu = (iso: string) => `${tanggal(iso)} · ${formatDateTime(iso).slice(-5)}`;

const identitas = computed(() =>
  [props.data.identitas.jabatan, props.data.identitas.unitKerja].filter(Boolean).join(' · '),
);

/** What happens next, in the words of the pegawai. */
const langkahBerikutnya = computed(() => {
  const usulan = props.data.usulan;
  if (!usulan) return '';
  switch (usulan.statusKey) {
    case 'verifikasi':
      return 'Berkas sedang diverifikasi oleh Tim Pembinaan JF.';
    case 'perbaikan':
      return usulan.diajukanSendiri
        ? 'Perbaiki berkas sesuai catatan verifikator, lalu kirim ulang usulan.'
        : 'Admin Satuan Kerja akan memperbaiki berkas dan mengirim ulang usulan Anda.';
    case 'disetujui':
      return 'Berkas Memenuhi Syarat. Tim Pembinaan JF menyiapkan surat usulan.';
    case 'ditetapkan':
      return 'Surat usulan sudah terbit. Menunggu hasil uji kompetensi dan sertifikat UKOM.';
    default:
      return 'Proses selesai. Sertifikat UKOM dapat diunduh di Pelacakan Status.';
  }
});
</script>

<template>
  <section class="dash-wrap pd" data-section="dashboard-pegawai">
    <header class="pd-head">
      <div class="pd-head-text">
        <p class="pd-eyebrow">Selamat datang</p>
        <h1 class="pd-name">{{ auth.user?.name }}</h1>
        <p v-if="identitas" class="pd-meta" data-section="identitas">{{ identitas }}</p>
      </div>
      <div class="pd-actions">
        <RouterLink :to="{ name: 'pelacakan-status' }" class="btn btn--ghost" data-action="lacak">
          Lacak Status
        </RouterLink>
        <RouterLink
          v-if="canSubmit"
          :to="{ name: 'pengajuan' }"
          class="btn btn--primary pd-btn-lg"
          data-action="ajukan-usulan"
        >
          <AppIcon name="plus" /> Ajukan Usulan
        </RouterLink>
      </div>
    </header>

    <div class="pd-grid">
      <article class="dash-card pd-card" data-section="posisi-usulan">
        <template v-if="data.usulan">
          <div class="pd-card-top">
            <div class="pd-card-titles">
              <h2 class="pd-label">Posisi Usulan Saya</h2>
              <p class="pd-title">{{ data.usulan.jenisUsulan }}</p>
              <p v-if="data.usulanAktif > 1" class="pd-aktif" data-section="usulan-aktif">
                Usulan terbaru dari {{ data.usulanAktif }} usulan aktif ·
                <RouterLink :to="{ name: 'pelacakan-status' }" data-action="lihat-semua"
                  >Lihat semua</RouterLink
                >
              </p>
            </div>
            <StatusBadge :status="data.usulan.statusKey" :label="BADGE[data.usulan.statusKey]" />
          </div>

          <ol class="pd-stepper" aria-label="Tahap usulan">
            <li
              v-for="(stage, i) in data.usulan.stages"
              :key="stage.key"
              class="pd-step"
              :data-stage="stage.key"
              :data-state="stage.state"
            >
              <span class="pd-step-dot" aria-hidden="true">
                <AppIcon v-if="stage.state === 'done'" name="check" />
                <AppIcon v-else-if="stage.state === 'perbaikan'" name="alert-triangle" />
                <template v-else>{{ i + 1 }}</template>
              </span>
              <span class="pd-step-label">{{ STAGE_LABELS[stage.key] }}</span>
              <span class="pd-step-state" :class="{ 'sr-only': stage.state !== 'perbaikan' }">
                {{ STATE_TEXT[stage.state] }}
              </span>
            </li>
          </ol>

          <p
            v-if="data.usulan.catatan"
            class="pd-catatan"
            :data-perbaikan="data.usulan.statusKey === 'perbaikan'"
            data-section="catatan"
          >
            <strong>Catatan:</strong> {{ data.usulan.catatan }}
          </p>
          <div class="pd-next">
            <p data-section="langkah-berikutnya">
              <strong>Langkah berikutnya:</strong> {{ langkahBerikutnya }}
            </p>
            <RouterLink
              :to="{ name: 'pelacakan-status.show', params: { id: data.usulan.id } }"
              class="pd-link"
            >
              Lihat Detail Usulan
            </RouterLink>
          </div>
        </template>

        <template v-else>
          <h2 class="pd-label">Posisi Usulan Saya</h2>
          <EmptyState
            v-if="canSubmit"
            icon="file-plus"
            title="Belum ada usulan"
            data-section="belum-ada-usulan"
            data-kind="pusat"
          >
            Anda belum mengirim usulan. Isi formulir dan unggah berkas persyaratan untuk memulai.
            <template #action>
              <RouterLink :to="{ name: 'pengajuan' }" class="btn btn--primary btn--sm">
                <AppIcon name="plus" /> Ajukan Usulan
              </RouterLink>
            </template>
          </EmptyState>
          <EmptyState
            v-else
            icon="users"
            title="Belum ada usulan"
            data-section="belum-ada-usulan"
            data-kind="daerah"
          >
            Usulan Anda diajukan oleh Admin Satuan Kerja. Progresnya tampil di sini setelah usulan
            dikirim.
          </EmptyState>
        </template>
      </article>

      <article class="dash-card pd-card pd-ak" data-section="angka-kredit">
        <h2 class="pd-label">Angka Kredit Saya</h2>
        <template v-if="data.angkaKredit">
          <p class="pd-ak-value" data-angka-kredit>
            {{ formatAngkaKredit(data.angkaKredit.nilai) }}
          </p>
          <div class="pd-ak-foot">
            <span class="pd-sync-badge"
              ><span aria-hidden="true"></span> Sinkron dari Harmonis</span
            >
            <p class="pd-muted">Terakhir diperbarui: {{ tanggal(data.angkaKredit.syncedAt) }}</p>
          </div>
        </template>
        <template v-else>
          <p class="pd-ak-value pd-ak-empty">-</p>
          <div class="pd-ak-foot">
            <p class="pd-muted">Belum disinkronkan dari Harmonis.</p>
            <RouterLink :to="{ name: 'angka-kredit' }" class="pd-link">Sinkronkan</RouterLink>
          </div>
        </template>
      </article>
    </div>

    <article class="dash-card pd-card" data-section="aktivitas-terakhir">
      <h2 class="pd-card-heading">Aktivitas Terakhir</h2>
      <ol v-if="data.aktivitas.length" class="pd-timeline">
        <li
          v-for="(item, i) in data.aktivitas"
          :key="item.id"
          class="pd-tl-item"
          :data-latest="i === 0"
        >
          <span class="pd-tl-dot" aria-hidden="true"></span>
          <div class="pd-tl-main">
            <p class="pd-tl-title">{{ item.judul }}</p>
            <p v-if="item.catatan" class="pd-tl-note">Catatan: {{ item.catatan }}</p>
          </div>
          <time class="pd-tl-time" :datetime="item.createdAt">
            {{ waktu(item.createdAt) }}
          </time>
        </li>
      </ol>
      <p v-else class="pd-muted">Belum ada aktivitas usulan.</p>
    </article>

    <div
      v-if="!data.laporan.terkirim"
      class="pd-banner"
      role="status"
      data-section="banner-laporan"
    >
      <AppIcon name="alert-circle" />
      <span class="pd-banner-text">
        Laporan angka kredit tahun {{ data.laporan.tahun }} belum dikirim.
      </span>
      <RouterLink :to="{ name: 'angka-kredit' }" class="pd-banner-link">Lapor Sekarang</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.pd {
  display: flex;
  flex-direction: column;
  gap: var(--sp-6);
  max-width: 1240px;
  padding-top: var(--sp-6);
  padding-bottom: var(--sp-8);
}
.pd-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: var(--sp-4);
  flex-wrap: wrap;
}
.pd-head-text {
  min-width: 0;
}
.pd-eyebrow {
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--c-text-muted);
}
.pd-name {
  margin: var(--sp-1) 0;
  font-size: var(--fs-2xl);
  font-weight: var(--fw-bold);
  line-height: var(--lh-tight);
  color: var(--c-text);
  overflow-wrap: anywhere;
}
.pd-meta {
  font-size: var(--fs-base);
  color: var(--c-text-muted);
}
.pd-actions {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  flex-wrap: wrap;
}
.pd-btn-lg {
  min-height: 44px;
  padding: 0 var(--sp-6);
  font-size: var(--fs-base);
}
.pd-grid {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  gap: var(--sp-6);
}
.pd-card {
  padding: var(--sp-6);
}
.pd-card-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--sp-3);
  flex-wrap: wrap;
}
.pd-label {
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  color: var(--c-text-2);
}
.pd-title {
  margin-top: var(--sp-1);
  font-size: var(--fs-lg);
  font-weight: var(--fw-bold);
  color: var(--c-text);
}
.pd-aktif {
  margin-top: var(--sp-1);
  font-size: var(--fs-sm);
  color: var(--c-text-muted);
}
.pd-card-heading {
  margin-bottom: var(--sp-5);
  font-size: var(--fs-lg);
  font-weight: var(--fw-semibold);
  color: var(--c-text);
}

/* Stepper: dots on one line, labels below */
.pd-stepper {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: var(--sp-6) 0 var(--sp-5);
  list-style: none;
}
.pd-step {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  min-width: 0;
}
.pd-step:not(:last-child)::after {
  content: '';
  position: absolute;
  top: 15px;
  left: 40px;
  right: 8px;
  height: 3px;
  border-radius: var(--r-pill);
  background: var(--c-border);
}
.pd-step[data-state='done']:not(:last-child)::after {
  background: var(--c-primary);
}
.pd-step-dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid var(--c-border-strong);
  background: var(--c-surface);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--c-text-muted);
}
.pd-step-dot .icon {
  width: 16px;
  height: 16px;
}
.pd-step[data-state='active'] .pd-step-dot,
.pd-step[data-state='done'] .pd-step-dot {
  border-color: var(--c-primary);
  background: var(--c-primary);
  color: var(--c-on-primary);
}
.pd-step[data-state='active'] .pd-step-dot {
  box-shadow: 0 0 0 4px var(--c-info-bg);
}
.pd-step[data-state='perbaikan'] .pd-step-dot {
  border-color: var(--s-perbaikan-bar);
  background: var(--s-perbaikan-bg);
  color: var(--s-perbaikan);
}
.pd-step-label {
  font-size: var(--fs-sm);
  color: var(--c-text-muted);
}
.pd-step[data-state='active'] .pd-step-label,
.pd-step[data-state='perbaikan'] .pd-step-label {
  font-size: var(--fs-base);
  font-weight: var(--fw-semibold);
  color: var(--c-link);
}
.pd-step[data-state='perbaikan'] .pd-step-label {
  color: var(--s-perbaikan);
}
.pd-step-state {
  margin-top: calc(-1 * var(--sp-2));
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  color: var(--s-perbaikan);
}
.pd-catatan {
  margin-bottom: var(--sp-4);
  padding: var(--sp-2) var(--sp-3);
  border-left: 3px solid var(--c-border-strong);
  border-radius: var(--r-sm);
  background: var(--c-surface-2);
  color: var(--c-text-2);
  font-size: var(--fs-sm);
  overflow-wrap: anywhere;
}
.pd-catatan[data-perbaikan='true'] {
  border-left-color: var(--s-perbaikan-bar);
  background: var(--s-perbaikan-bg);
  color: var(--s-perbaikan);
}
.pd-next {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--sp-3);
  flex-wrap: wrap;
  padding-top: var(--sp-4);
  border-top: 1px solid var(--c-border);
  font-size: var(--fs-sm);
  color: var(--c-text-muted);
}
.pd-next strong {
  color: var(--c-text);
}
.pd-link {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--c-link);
  text-decoration: none;
  white-space: nowrap;
}
.pd-link:hover {
  text-decoration: underline;
}

/* Angka kredit */
.pd-ak {
  display: flex;
  flex-direction: column;
}
.pd-ak-value {
  margin-top: var(--sp-3);
  font-size: 40px;
  font-weight: var(--fw-bold);
  line-height: 1.1;
  color: var(--c-text);
  font-variant-numeric: tabular-nums;
}
.pd-ak-empty {
  color: var(--c-text-faint);
}
.pd-ak-foot {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sp-3);
  margin-top: auto;
  padding-top: var(--sp-6);
}
.pd-sync-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: var(--r-pill);
  background: var(--c-success-bg);
  color: var(--c-success);
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
}
.pd-sync-badge span {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}
.pd-muted {
  font-size: var(--fs-sm);
  color: var(--c-text-muted);
}

/* Aktivitas */
.pd-timeline {
  list-style: none;
}
.pd-tl-item {
  position: relative;
  display: grid;
  grid-template-columns: 12px minmax(0, 1fr) auto;
  gap: var(--sp-4);
  padding-bottom: var(--sp-6);
}
.pd-tl-item:last-child {
  padding-bottom: 0;
}
.pd-tl-item:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 5px;
  top: 18px;
  bottom: 4px;
  width: 2px;
  background: var(--c-border);
}
.pd-tl-dot {
  width: 10px;
  height: 10px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--c-text-faint);
}
.pd-tl-item[data-latest='true'] .pd-tl-dot {
  background: var(--c-primary);
  box-shadow: 0 0 0 3px var(--c-info-bg);
}
.pd-tl-title {
  font-size: var(--fs-base);
  font-weight: var(--fw-semibold);
  color: var(--c-text);
}
.pd-tl-note {
  margin-top: 2px;
  font-size: var(--fs-sm);
  color: var(--c-text-muted);
  overflow-wrap: anywhere;
}
.pd-tl-time {
  font-size: var(--fs-sm);
  color: var(--c-text-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* Banner */
.pd-banner {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-4) var(--sp-6);
  border: 1px solid color-mix(in srgb, var(--c-warning) 30%, transparent);
  border-radius: var(--r-xl);
  background: var(--c-warning-bg);
  color: var(--c-warning);
  font-size: var(--fs-base);
}
.pd-banner-text {
  flex: 1;
}
.pd-banner-link {
  font-weight: var(--fw-semibold);
  color: var(--c-link);
  text-decoration: none;
  white-space: nowrap;
}
.pd-banner-link:hover {
  text-decoration: underline;
}

@media (max-width: 900px) {
  .pd-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 640px) {
  .pd {
    gap: var(--sp-4);
    padding: var(--sp-4) var(--sp-3) var(--sp-6);
  }
  .pd-name {
    font-size: var(--fs-xl);
  }
  .pd-actions,
  .pd-actions .btn {
    width: 100%;
  }
  .pd-card {
    padding: var(--sp-4);
  }
  .pd-stepper {
    margin: var(--sp-5) 0 var(--sp-4);
  }
  .pd-step:not(:last-child)::after {
    left: 36px;
    right: 4px;
  }
  .pd-step-label,
  .pd-step[data-state='active'] .pd-step-label,
  .pd-step[data-state='perbaikan'] .pd-step-label {
    font-size: var(--fs-xs);
  }
  .pd-tl-item {
    grid-template-columns: 12px minmax(0, 1fr);
    gap: 2px var(--sp-3);
  }
  .pd-tl-time {
    grid-column: 2;
    font-size: var(--fs-xs);
  }
  .pd-banner {
    flex-wrap: wrap;
    padding: var(--sp-3) var(--sp-4);
    font-size: var(--fs-sm);
  }
}
</style>
