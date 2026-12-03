<script setup lang="ts">
import type { VerifikasiListData } from '../api/staff';
import { useListPath, usePageData } from '../api/usePageData';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import PageState from '../components/PageState.vue';
import PaginationNav from '../components/PaginationNav.vue';
import StaffFilterBar from '../components/StaffFilterBar.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { formatDateTime } from '../layouts/datetime';
import { useFlashStore } from '../stores/flash';

const notice = useFlashStore().take();
const { data, error, load } = usePageData<VerifikasiListData>(useListPath('verifikasi'));
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title">
        <AppIcon name="search-check" /> Verifikasi Berkas Usulan Pegawai
      </h1>
      <p class="page-header-desc">
        Daftar pegawai, berkas pegawai, pemeriksaan, perbaikan, dan keputusan MS/TMS
      </p>
    </div>

    <div class="stack">
      <AppAlert v-if="notice" :type="notice.type">{{ notice.message }}</AppAlert>
      <PageState :error="error" :loading="!data" @retry="load" />

      <div v-if="data" class="card card--flush">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="users" /> Daftar Pegawai</h2>
          <span v-if="!error" class="group-count" role="status">{{ data.meta.total }} usulan</span>
        </div>

        <StaffFilterBar
          :filters="data.filters"
          prefix="vb"
          apply-label="Terapkan"
          reset-label="Reset"
        />

        <template v-if="!error">
          <EmptyState v-if="data.data.length === 0" title="Tidak ada usulan yang sesuai filter." />
          <div v-else class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Pegawai</th>
                  <th>Jabatan &amp; Jenis Usulan</th>
                  <th>Diajukan oleh</th>
                  <th>Status</th>
                  <th>Dikirim</th>
                  <th><span class="sr-only">Aksi</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in data.data" :key="item.id" :data-usulan="item.id">
                  <td>
                    <div class="cell-strong">{{ item.namaLengkap }}</div>
                    <div class="cell-sub">NIP {{ item.nip }}</div>
                    <div class="cell-sub">{{ item.satuanKerja }}</div>
                  </td>
                  <td>
                    <div class="cell-strong">{{ item.jabatanFungsional }}</div>
                    <div class="cell-sub">{{ item.jenisUsulan }}</div>
                  </td>
                  <td class="cell-sub">{{ item.diajukanOleh }}</td>
                  <td>
                    <StatusBadge :status="item.statusKey" :label="item.statusLabel" />
                    <div v-if="item.hasilVerifikasi" class="cell-sub">
                      Hasil: {{ item.hasilVerifikasi.toUpperCase() }}
                    </div>
                  </td>
                  <td class="cell-sub nowrap">{{ formatDateTime(item.submittedAt) }}</td>
                  <td>
                    <RouterLink
                      :to="{ name: 'verifikasi.show', params: { id: item.id } }"
                      class="btn btn--primary btn--sm"
                      :aria-label="`Periksa ${item.namaLengkap}`"
                    >
                      Periksa
                    </RouterLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <PaginationNav class="card-footer" :meta="data.meta" />
        </template>
      </div>
    </div>
  </div>
</template>
