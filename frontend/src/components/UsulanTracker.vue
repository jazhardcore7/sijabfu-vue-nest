<script setup lang="ts">
import { computed } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import type { TrackerData } from '../api/usulan';
import { formatDate, formatDateTime } from '../layouts/datetime';
import AppAlert from './AppAlert.vue';
import AppIcon from './AppIcon.vue';
import FileActions from './FileActions.vue';

/** Tracker of one submitted proposal (FR-PS-1 to FR-PS-5). Without `fixRoute` it is read-only. */
const props = defineProps<{ detail: TrackerData; fixRoute?: RouteLocationRaw }>();

const STATE_LABELS = {
  done: 'Selesai',
  active: 'Sedang Diproses',
  perbaikan: 'Perbaikan',
  pending: 'Belum Mulai',
};

const usulan = computed(() => props.detail.usulan);
const summary = computed(() => [
  ['Nama Lengkap', usulan.value.namaLengkap],
  ['NIP', usulan.value.nip],
  ['Jabatan Fungsional', usulan.value.jabatanFungsional],
  ['Jenis Usulan', usulan.value.jenisUsulan],
  ['Satuan Kerja', usulan.value.satuanKerja],
  ['Email', usulan.value.email],
  ['Nomor Surat', usulan.value.nomorSurat],
  ['Hal Surat', usulan.value.halSurat],
]);
</script>

<template>
  <div class="stack">
    <div class="pb-hero" :data-status-key="usulan.statusKey">
      <div class="pb-hero-top">
        <div>
          <div class="pb-hero-label">Nama Pegawai</div>
          <div class="pb-hero-name">{{ usulan.namaLengkap }}</div>
          <div class="pb-hero-meta">
            <span class="pb-hero-chip"><AppIcon name="user" /> {{ usulan.jabatanFungsional }}</span>
            <span class="pb-hero-chip"><AppIcon name="file-text" /> {{ usulan.jenisUsulan }}</span>
            <span class="pb-hero-chip">
              <AppIcon name="calendar" /> Dikirim: {{ formatDate(usulan.submittedAt) }}
            </span>
            <span class="pb-hero-chip" data-section="diajukan-oleh">
              <AppIcon name="user" /> Diajukan oleh: {{ usulan.diajukanOleh }}
            </span>
          </div>
        </div>
        <div class="pb-hero-badges">
          <span
            class="status-badge pb-badge-aktif"
            :data-status="usulan.statusKey"
            data-section="status-label"
            >● {{ usulan.statusLabel }}</span
          >
          <span
            v-if="usulan.hasilVerifikasi"
            class="hasil-badge"
            :class="usulan.hasilVerifikasi"
            :data-hasil="usulan.hasilVerifikasi"
          >
            <AppIcon :name="usulan.hasilVerifikasi === 'ms' ? 'check-circle' : 'alert-circle'" />
            Hasil Verifikasi: {{ usulan.hasilVerifikasi.toUpperCase() }}
          </span>
        </div>
      </div>
      <div class="pb-progress-label">
        <span>Progress Keseluruhan</span>
        <span>{{ detail.progress }}%</span>
      </div>
      <div
        class="progress"
        role="progressbar"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="detail.progress"
        aria-label="Progress Keseluruhan"
      >
        <div class="progress-fill" :style="{ width: `${detail.progress}%` }"></div>
      </div>
    </div>

    <AppAlert
      v-if="usulan.statusKey === 'perbaikan'"
      type="warning"
      title="Perbaikan diperlukan"
      data-section="perbaikan-banner"
    >
      <div>{{ usulan.catatan || 'Silakan perbaiki berkas yang ditandai.' }}</div>
      <ul v-if="detail.flaggedBerkas.length > 0" class="alert-list">
        <li v-for="berkas in detail.flaggedBerkas" :key="berkas.label">
          {{ berkas.label }}{{ berkas.catatan ? `: ${berkas.catatan}` : '' }}
        </li>
      </ul>
      <RouterLink
        v-if="fixRoute"
        :to="fixRoute"
        class="btn btn--primary btn--sm alert-action"
        data-action="perbaiki"
      >
        <AppIcon name="pencil" /> Perbaiki dan Kirim Ulang
      </RouterLink>
    </AppAlert>
    <AppAlert
      v-else-if="usulan.catatan"
      type="info"
      title="Catatan dari Tim Pembinaan JF"
      data-section="catatan-terbaru"
    >
      {{ usulan.catatan }}
    </AppAlert>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title"><AppIcon name="route" /> Status Usulan</h2>
      </div>
      <div class="card-body">
        <ol class="pb-lanes">
          <li
            v-for="(stage, i) in detail.stages"
            :key="stage.key"
            class="pb-lane"
            :data-stage="stage.key"
            :data-state="stage.state"
          >
            <span class="pb-step-num">
              <AppIcon v-if="stage.state === 'done'" name="check" />
              <template v-else>{{ i + 1 }}</template>
            </span>
            <div class="pb-lane-body">
              <div class="pb-lane-head">
                <span class="pb-lane-actor-name">{{ stage.label }}</span>
                <span class="pb-step-badge">{{ STATE_LABELS[stage.state] }}</span>
              </div>
              <div class="pb-step-desc">{{ stage.desc }}</div>
            </div>
          </li>
        </ol>
      </div>
    </div>

    <div v-if="detail.surat || detail.sertifikat" class="card card--flush">
      <div v-if="detail.surat" class="doc-row" data-section="surat-usulan">
        <div>
          <div class="doc-title"><AppIcon name="file-text" /> Surat Usulan</div>
          <div class="doc-sub">Surat usulan UKOM yang diterbitkan Tim Pembinaan JF</div>
        </div>
        <div v-if="detail.surat.uploaded" class="doc-actions">
          <FileActions :id="usulan.id" type="surat" label="Surat Usulan" primary />
        </div>
        <span v-else class="badge-muted">Dokumen belum diunggah</span>
      </div>
      <div v-if="detail.sertifikat" class="doc-row" data-section="sertifikat-ukom">
        <div>
          <div class="doc-title"><AppIcon name="shield" /> Sertifikat UKOM</div>
          <div v-if="detail.sertifikat.hasilUkom" class="doc-sub" data-section="hasil-ukom">
            Hasil UKOM: {{ detail.sertifikat.hasilUkom }}
          </div>
        </div>
        <div v-if="detail.sertifikat.uploaded" class="doc-actions">
          <FileActions :id="usulan.id" type="sertifikat" label="Sertifikat UKOM" primary />
        </div>
        <span v-else class="badge-muted">Dokumen belum diunggah</span>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title"><AppIcon name="clock" /> Riwayat Status</h2>
      </div>
      <div v-if="detail.logs.length === 0" class="card-body dash-muted">
        Belum ada riwayat perubahan status.
      </div>
      <ul v-else class="timeline" data-section="timeline">
        <li v-for="log in detail.logs" :key="log.id" :data-log-to="log.toStatus">
          <div class="timeline-date">{{ formatDateTime(log.createdAt) }}</div>
          <div>
            <div class="timeline-main">
              {{ log.from ?? 'Dikirim' }} → <strong>{{ log.to }}</strong>
            </div>
            <div class="timeline-actor">oleh {{ log.actorRole }}</div>
            <div v-if="log.catatan" class="timeline-note">{{ log.catatan }}</div>
          </div>
        </li>
      </ul>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title"><AppIcon name="file-text" /> Ringkasan Usulan</h2>
      </div>
      <dl class="pb-detail-grid">
        <div v-for="[label, value] in summary" :key="label" class="pb-detail-row">
          <dt class="pb-detail-label">{{ label }}</dt>
          <dd class="pb-detail-value">{{ value }}</dd>
        </div>
      </dl>
    </div>

    <div class="pb-help">
      <AppIcon name="message" />
      <div>
        <div class="pb-help-title">Ada pertanyaan?</div>
        <div class="pb-help-text">
          Jika ada pertanyaan terkait status usulan Anda, silakan hubungi Tim Kerja Pembinaan JF
          melalui halaman <RouterLink :to="{ name: 'tim-kerja' }">Tim Kerja</RouterLink>.
        </div>
      </div>
    </div>
  </div>
</template>
