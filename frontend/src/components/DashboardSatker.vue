<script setup lang="ts">
import { computed } from 'vue';
import type { SatkerDashboardData } from '../api/dashboard';
import { useAuthStore } from '../stores/auth';
import AppAlert from './AppAlert.vue';
import DashboardJfFilter from './DashboardJfFilter.vue';
import DashboardRingkasan from './DashboardRingkasan.vue';
import DashboardTracking from './DashboardTracking.vue';
import EmptyState from './EmptyState.vue';

/**
 * FR-SATKER-5, FR-SATKER-15 (stage 2B): the province of the Admin, whoever submitted. Read-only:
 * the queue waits for Tim JF, and only own submissions open in Pelacakan.
 */
const props = defineProps<{ data: SatkerDashboardData }>();

const auth = useAuthStore();
const angka = new Intl.NumberFormat('id-ID');
/** From this many days the waiting time is marked. */
const LAMA = 7;

const wilayah = computed(() =>
  props.data.provinsi ? `BPS Provinsi ${props.data.provinsi.nama}` : 'Provinsi belum diisi',
);
const kosong = computed(() => props.data.ringkasan.total === 0);
const catatan = computed(() =>
  props.data.jf && props.data.provinsi
    ? `Menampilkan data Jabatan Fungsional ${props.data.jf} di Provinsi ${props.data.provinsi.nama}.`
    : 'Seluruh data di bawah mengikuti JF yang dipilih.',
);
const jfSpasi = computed(() => (props.data.jf ? ` ${props.data.jf}` : ''));
const trackingMeta = computed(() => {
  const nama = props.data.provinsi?.nama ?? '';
  const { selesai, total } = props.data.ringkasan;
  return props.data.jf ? `${selesai} dari ${total} · ${nama}` : nama;
});

function menunggu(hari: number): string {
  if (hari === 0) return 'Hari ini';
  return hari >= LAMA ? `Menunggu ${hari} hari` : `${hari} hari`;
}
</script>

<template>
  <section class="dash-wrap tj" data-section="dashboard-admin-satker">
    <header class="tj-head">
      <p class="tj-eyebrow">Selamat datang</p>
      <h1 class="tj-name">{{ auth.user?.name }}</h1>
      <p class="tj-tagline" data-value="wilayah">{{ wilayah }}</p>
    </header>

    <AppAlert v-if="!data.provinsi" type="warning" data-section="provinsi-kosong">
      Provinsi akun Anda belum diisi, sehingga belum ada pegawai dan usulan yang dapat ditampilkan.
      Hubungi Super Admin untuk melengkapi satuan kerja Anda.
    </AppAlert>

    <DashboardJfFilter :jf="data.jf" :options="data.jfOptions" :note="catatan" />

    <div v-if="kosong" class="dash-card" data-section="empty-jf">
      <EmptyState
        icon="inbox"
        :title="data.jf ? `Belum ada usulan JF ${data.jf}` : 'Belum ada usulan di provinsi ini'"
      >
        <template v-if="data.jf">
          Belum ada usulan terkirim untuk jabatan fungsional ini di provinsi Anda.
          <RouterLink :to="{ query: {} }" class="tj-link">Tampilkan semua JF</RouterLink>
        </template>
        <template v-else>Usulan pegawai di provinsi Anda akan tampil di sini.</template>
      </EmptyState>
    </div>

    <template v-else>
      <DashboardRingkasan :ringkasan="data.ringkasan" />

      <article class="dash-card tj-card" data-section="antrean">
        <div class="tj-card-head">
          <h2 class="tj-card-title">Antrean Verifikasi{{ jfSpasi }}</h2>
          <p class="tj-muted" data-value="antrean-total">
            {{ angka.format(data.antrean.total) }} berkas{{ jfSpasi }} menunggu verifikasi
          </p>
        </div>
        <div v-if="data.antrean.items.length" class="table-wrap sa-table-wrap">
          <table class="table sa-table">
            <thead>
              <tr>
                <th scope="col">Nama Pegawai</th>
                <th scope="col">Satker</th>
                <th scope="col">Jenis</th>
                <th scope="col">Menunggu</th>
                <th scope="col" class="sa-aksi">Aksi</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in data.antrean.items"
                :key="`${item.jenis}-${item.id}`"
                :data-antrean="`${item.jenis}-${item.id}`"
              >
                <td class="cell-strong">{{ item.nama }}</td>
                <td>{{ item.satker }}</td>
                <td>
                  <span class="sa-pill" :data-jenis="item.jenis">{{ item.label }}</span>
                </td>
                <td>
                  <span :class="{ 'sa-lama': item.hari >= LAMA }" class="sa-wait">{{
                    menunggu(item.hari)
                  }}</span>
                </td>
                <td class="sa-aksi">
                  <RouterLink
                    v-if="item.jenis === 'angka_kredit'"
                    :to="{ name: 'satker.angka-kredit.show', params: { id: item.id } }"
                    class="btn btn--primary btn--sm"
                    data-action="lihat"
                    :aria-label="`Lihat laporan angka kredit ${item.nama}`"
                    >Lihat</RouterLink
                  >
                  <RouterLink
                    v-else-if="item.bisaDibuka"
                    :to="{ name: 'satker.pelacakan.show', params: { id: item.id } }"
                    class="btn btn--primary btn--sm"
                    data-action="lihat"
                    :aria-label="`Lihat usulan ${item.nama}`"
                    >Lihat</RouterLink
                  >
                  <span v-else class="tj-muted" data-value="admin-lain">Diajukan admin lain</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="tj-muted">Tidak ada berkas yang menunggu verifikasi.</p>
      </article>
    </template>

    <div class="tj-row tj-row--mid">
      <DashboardTracking
        v-if="!kosong"
        title="Tracking per Kabupaten/Kota"
        :meta="trackingMeta"
        :rows="data.tracking"
      />

      <article
        class="dash-card tj-card"
        :class="{ 'sa-full': kosong }"
        data-section="pegawai-wilayah"
      >
        <div class="tj-card-head">
          <h2 class="tj-card-title">Pegawai{{ jfSpasi }} di Wilayah</h2>
          <p class="tj-muted">{{ wilayah }}</p>
        </div>
        <ul v-if="data.pegawai.items.length" class="sa-pegawai">
          <li v-for="p in data.pegawai.items" :key="p.id" :data-pegawai="p.id">
            <div class="sa-pegawai-main">
              <p class="sa-pegawai-name">{{ p.nama }}</p>
              <p class="tj-muted sa-pegawai-jabatan">{{ p.jabatan ?? '-' }}</p>
            </div>
            <span class="sa-badges">
              <span class="sa-status" :data-status="p.status.key">{{ p.status.label }}</span>
              <span v-if="p.belumLaporAk" class="sa-status" data-status="ak">Belum Lapor AK</span>
            </span>
            <RouterLink
              v-if="p.bisaDiajukan"
              :to="{ name: 'satker.pengajuan.create', params: { pegawaiId: p.id } }"
              class="btn btn--secondary btn--sm sa-ajukan"
              data-action="ajukan"
              :aria-label="`Ajukan usulan untuk ${p.nama}`"
              >Ajukan Usulan</RouterLink
            >
          </li>
        </ul>
        <p v-else class="tj-muted">Belum ada pegawai di wilayah ini.</p>
        <RouterLink
          v-if="data.pegawai.total > data.pegawai.items.length"
          :to="{ name: 'satker.pengajuan.pilih-pegawai' }"
          class="tj-link"
          data-action="semua-pegawai"
          >Lihat semua ({{ angka.format(data.pegawai.total) }} pegawai)</RouterLink
        >
      </article>
    </div>
  </section>
</template>

<style scoped>
.sa-table-wrap {
  border: 1px solid var(--c-border);
  border-radius: var(--r-lg);
}
.sa-aksi {
  text-align: right;
}
.sa-pill {
  display: inline-flex;
  padding: 2px 10px;
  border-radius: var(--r-pill);
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  white-space: nowrap;
}
.sa-pill[data-jenis='usulan'] {
  background: var(--s-verifikasi-bg);
  color: var(--s-verifikasi);
}
.sa-pill[data-jenis='angka_kredit'] {
  background: var(--s-disetujui-bg);
  color: var(--s-disetujui);
}
.sa-wait {
  font-size: var(--fs-sm);
  color: var(--c-text-muted);
  white-space: nowrap;
}
.sa-lama {
  padding: 2px 10px;
  border-radius: var(--r-pill);
  background: var(--c-danger-bg);
  color: var(--c-danger);
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
}

.sa-full {
  grid-column: 1 / -1;
}
.sa-pegawai {
  margin: 0;
  padding: 0;
  list-style: none;
}
.sa-pegawai li {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-3) 0;
  border-top: 1px solid var(--c-border);
}
.sa-pegawai li:first-child {
  padding-top: 0;
  border-top: none;
}
.sa-pegawai-main {
  flex: 1;
  min-width: 0;
}
.sa-pegawai-name {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--c-text);
  overflow-wrap: anywhere;
}
.sa-pegawai-jabatan {
  font-size: var(--fs-xs);
}
.sa-badges {
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--sp-1);
}
.sa-status {
  padding: 2px 10px;
  border-radius: var(--r-pill);
  background: var(--c-surface-3);
  color: var(--c-text-2);
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  white-space: nowrap;
}
.sa-status[data-status='verifikasi'] {
  background: var(--s-verifikasi-bg);
  color: var(--s-verifikasi);
}
.sa-status[data-status='perbaikan'] {
  background: var(--s-perbaikan-bg);
  color: var(--s-perbaikan);
}
.sa-status[data-status='disetujui'],
.sa-status[data-status='ditetapkan'] {
  background: var(--s-disetujui-bg);
  color: var(--s-disetujui);
}
.sa-status[data-status='selesai'] {
  background: var(--s-selesai-bg);
  color: var(--s-selesai);
}
.sa-status[data-status='draf'] {
  background: var(--s-draf-bg);
  color: var(--s-draf);
}
.sa-status[data-status='ak'] {
  background: var(--c-warning-bg);
  color: var(--c-warning);
}
.sa-ajukan {
  flex-shrink: 0;
  border-color: var(--c-primary);
  color: var(--c-link);
}

@media (max-width: 640px) {
  /* The queue as stacked rows: no side scrolling to reach "Lihat" */
  .sa-table-wrap {
    border: none;
    border-radius: 0;
  }
  .sa-table thead {
    display: none;
  }
  .sa-table,
  .sa-table tbody {
    display: block;
  }
  .sa-table tr {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--sp-1) var(--sp-3);
    align-items: center;
    padding: var(--sp-3) 0;
    border-top: 1px solid var(--c-border);
  }
  .sa-table tr:first-child {
    border-top: none;
  }
  .sa-table td {
    padding: 0;
    border: none;
  }
  .sa-table td:nth-child(1) {
    grid-area: 1 / 1;
  }
  .sa-table td:nth-child(2) {
    grid-area: 2 / 1;
    font-size: var(--fs-xs);
    color: var(--c-text-muted);
  }
  .sa-table td:nth-child(3) {
    grid-area: 3 / 1;
  }
  .sa-table td:nth-child(4) {
    grid-area: 3 / 2;
    text-align: right;
  }
  .sa-table td:nth-child(5) {
    grid-area: 1 / 2 / 3 / 3;
  }
  .sa-pegawai li {
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  .sa-pegawai-main {
    flex-basis: 100%;
  }
}
</style>
