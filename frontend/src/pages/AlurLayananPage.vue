<script setup lang="ts">
import { computed } from 'vue';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import type { IconName } from '../components/icons';
import { useAuthStore, type Role } from '../stores/auth';
import { useFlashStore } from '../stores/flash';

/** Static page (PRD 5.2). */
const notice = useFlashStore().take();
const auth = useAuthStore();

/** Staff have no tracker, so no card that leads to one. */
const TRACKER: Partial<Record<Role, string>> = {
  pegawai: 'pelacakan-status',
  admin_satker: 'satker.pelacakan.index',
};
const tracker = computed(() => auth.user && TRACKER[auth.user.role]);

const FLOW: [IconName, string][] = [
  ['search-check', 'Verifikasi'],
  ['file-text', 'Surat Usulan Ukom'],
  ['users', 'Pengelola'],
  ['shield', 'Ukom'],
  ['home', 'Instansi Pembina'],
  ['bell', 'Pengumuman'],
];

const STEPS: [string, string][] = [
  [
    'Verifikasi',
    'Tim Kerja Pembinaan JF BPS melakukan verifikasi kelengkapan dan keabsahan dokumen usulan yang diajukan oleh pegawai. Pastikan seluruh persyaratan administrasi telah dipenuhi sebelum berkas diteruskan.',
  ],
  [
    'Akses Surat Usulan Ukom',
    'Setelah berkas dinyatakan lengkap, pegawai diberikan surat usulan untuk mengikuti Uji Kompetensi (Ukom). Surat ini menjadi dokumen resmi yang menerangkan bahwa pegawai telah memenuhi syarat administrasi.',
  ],
  [
    'Pengelola',
    'Berkas dan surat usulan diproses oleh unit pengelola kepegawaian (Biro SDM / Bagian Kepegawaian) untuk pencatatan resmi, verifikasi internal, dan koordinasi penjadwalan uji kompetensi.',
  ],
  [
    'Uji Kompetensi (Ukom)',
    'Pegawai mengikuti Uji Kompetensi teknis dan manajerial sesuai jenjang jabatan fungsional yang diusulkan. Ukom diselenggarakan oleh instansi pembina atau lembaga sertifikasi yang ditunjuk.',
  ],
  [
    'Dibagi ke Instansi Pembina',
    'Hasil Uji Kompetensi beserta seluruh berkas dikirimkan ke Instansi Pembina jabatan fungsional terkait (misal: BKN, Kemenkominfo) untuk ditelaah, divalidasi, dan diproses penetapannya.',
  ],
  [
    'Pengumuman',
    'Hasil akhir proses pengusulan jabatan fungsional diumumkan secara resmi. Pegawai yang dinyatakan lulus akan menerima Surat Keputusan (SK) Pengangkatan dalam Jabatan Fungsional.',
  ],
];
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="route" /> Alur Layanan SIGMA JF</h1>
      <p class="page-header-desc">
        Panduan lengkap proses pengusulan jabatan fungsional di lingkungan BPS Republik Indonesia
      </p>
    </div>

    <AppAlert v-if="notice" :type="notice.type">{{ notice.message }}</AppAlert>

    <section class="card timeline-summary">
      <div class="card-header">
        <h2 class="card-title"><AppIcon name="activity" /> Ringkasan Alur Proses</h2>
      </div>
      <ol class="timeline-flow card-body">
        <li v-for="[icon, label] in FLOW" :key="label" class="flow-step">
          <AppIcon :name="icon" /> {{ label }}
        </li>
      </ol>
    </section>

    <ol class="steps-container">
      <li v-for="([title, description], i) in STEPS" :key="title" class="step-item">
        <span class="step-number-circle" aria-hidden="true">0{{ i + 1 }}</span>
        <div class="step-card">
          <div class="step-card-header">
            <h3 class="step-card-title">{{ title }}</h3>
            <span class="step-card-tag">Langkah 0{{ i + 1 }}</span>
          </div>
          <div class="step-card-desc">{{ description }}</div>
        </div>
      </li>
    </ol>

    <RouterLink v-if="tracker" :to="{ name: tracker }" class="progress-cta-card">
      <div class="progress-cta-text">
        <h3><AppIcon name="activity" /> Cek Progress Berkas Anda</h3>
        <p>
          Pantau posisi berkas usulan jabatan fungsional Anda secara real-time — lihat sudah sampai
          tahap mana prosesnya.
        </p>
      </div>
      <span class="btn btn--primary progress-cta-btn">
        Lihat Status <AppIcon name="chevron-right" />
      </span>
    </RouterLink>

    <AppAlert type="info" title="Informasi Penting" class="alur-info">
      Seluruh proses pengusulan jabatan fungsional wajib dilakukan melalui unit kerja masing-masing
      dan dikoordinasikan dengan Tim Kerja Pembinaan JF BPS RI Pusat. Untuk pertanyaan lebih lanjut,
      silakan hubungi tim kami melalui halaman
      <RouterLink :to="{ name: 'tim-kerja' }">Tim Kerja</RouterLink>.
    </AppAlert>
  </div>
</template>
