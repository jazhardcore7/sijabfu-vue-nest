<script setup lang="ts">
import { formatAngkaKredit, type LaporanStatus } from '../api/angka-kredit';
import { laporanApi, type LaporanReviewListData } from '../api/laporan-angka-kredit';
import { useListPath, usePageData } from '../api/usePageData';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import ListFilterBar from '../components/ListFilterBar.vue';
import PageState from '../components/PageState.vue';
import PaginationNav from '../components/PaginationNav.vue';
import { formatDateTime } from '../layouts/datetime';

/**
 * Yearly angka kredit reports: of every pegawai for review by Tim Pembinaan JF, or, with `satker`,
 * of the pegawai in the province of an Admin Provinsi, read-only.
 */
const props = defineProps<{ satker?: boolean }>();
const { data, error, load } = usePageData<LaporanReviewListData>(
  useListPath(laporanApi(props.satker)),
);
const detailRoute = props.satker ? 'satker.angka-kredit.show' : 'laporan-ak.show';
/** Only Tim JF reviews; everyone else looks. */
const aksi = (status: LaporanStatus) =>
  !props.satker && status === 'terkirim' ? 'Review' : 'Lihat';

const STATUS_COLOR: Record<LaporanStatus, string> = {
  terkirim: 'verifikasi',
  diterima: 'selesai',
  perbaikan: 'perbaikan',
};
</script>

<template>
  <div class="lak-page">
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="clipboard-check" /> Pelaporan Angka Kredit</h1>
      <p class="page-header-desc">
        {{
          satker
            ? 'Laporan angka kredit tahunan pegawai di provinsi Anda beserta status review Tim Pembinaan JF.'
            : 'Review laporan angka kredit tahunan yang dikirim pegawai beserta bukti PDF-nya.'
        }}
      </p>
    </div>

    <div class="stack">
      <PageState :error="error" :loading="!data" @retry="load" />

      <div v-if="data" class="card card--flush">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="file-text" /> Daftar Laporan</h2>
          <span v-if="!error" class="group-count" role="status">{{ data.meta.total }} laporan</span>
        </div>

        <ListFilterBar
          :filters="data.filters"
          prefix="lak"
          apply-label="Terapkan"
          reset-label="Reset"
        />

        <template v-if="!error">
          <EmptyState v-if="data.data.length === 0" title="Tidak ada laporan yang sesuai filter." />
          <div v-else class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th scope="col">Pegawai</th>
                  <th scope="col">Tahun</th>
                  <th scope="col">Angka Kredit</th>
                  <th scope="col">Status</th>
                  <th scope="col">Dikirim</th>
                  <th scope="col"><span class="sr-only">Aksi</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in data.data" :key="item.id" :data-laporan="item.id">
                  <td>
                    <div class="cell-strong">{{ item.nama }}</div>
                    <div class="cell-sub">NIP {{ item.nip }}</div>
                    <div class="cell-sub">{{ item.satker }}</div>
                  </td>
                  <td class="cell-strong">{{ item.tahun }}</td>
                  <td>{{ formatAngkaKredit(item.angkaKredit) }}</td>
                  <td>
                    <span class="status-badge" :data-status="STATUS_COLOR[item.status]">
                      {{ item.statusLabel }}
                    </span>
                  </td>
                  <td class="cell-sub nowrap">{{ formatDateTime(item.submittedAt) }}</td>
                  <td>
                    <RouterLink
                      :to="{ name: detailRoute, params: { id: item.id } }"
                      class="btn btn--sm"
                      :class="aksi(item.status) === 'Review' ? 'btn--primary' : 'btn--secondary'"
                      :aria-label="`${aksi(item.status)} laporan ${item.nama} tahun ${item.tahun}`"
                    >
                      {{ aksi(item.status) }}
                    </RouterLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <PaginationNav class="card-footer" :meta="data.meta" noun="laporan" />
        </template>
      </div>
    </div>
  </div>
</template>
