<script setup lang="ts">
import type { TrackedUsulanListData } from '../api/satker';
import { useListPath, usePageData } from '../api/usePageData';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import ListFilterBar from '../components/ListFilterBar.vue';
import PageState from '../components/PageState.vue';
import PaginationNav from '../components/PaginationNav.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { formatDate } from '../layouts/datetime';
import { useFlashStore } from '../stores/flash';

/** Submitted proposals of this Admin Satker (FR-SATKER-14). */
const notice = useFlashStore().take();
const { data, error, load } = usePageData<TrackedUsulanListData>(useListPath('satker/pelacakan'));
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="activity" /> Pelacakan Status</h1>
      <p class="page-header-desc">
        Pantau status usulan yang Anda ajukan, unduh surat usulan, dan lihat sertifikat UKOM pegawai
      </p>
    </div>

    <div class="stack">
      <AppAlert v-if="notice" :type="notice.type">{{ notice.message }}</AppAlert>
      <PageState :error="error" :loading="!data" @retry="load" />

      <div v-if="data" class="card card--flush" data-section="pelacakan-satker">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="activity" /> Usulan Terkirim</h2>
          <span v-if="!error" class="group-count" role="status">{{ data.meta.total }} usulan</span>
        </div>

        <ListFilterBar
          :filters="data.filters"
          prefix="pl"
          apply-label="Terapkan"
          reset-label="Reset"
        />

        <template v-if="!error">
          <EmptyState v-if="data.data.length === 0" title="Belum ada usulan terkirim.">
            Usulan muncul di sini setelah Anda mengirimnya dari menu Pengajuan Usulan.
          </EmptyState>
          <div v-else class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Pegawai</th>
                  <th>Jabatan &amp; Jenis Usulan</th>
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
                  <td>
                    <StatusBadge :status="item.statusKey" :label="item.statusLabel" />
                    <div class="cell-sub">{{ item.progress }}% selesai</div>
                  </td>
                  <td class="cell-sub nowrap">{{ formatDate(item.submittedAt) }}</td>
                  <td>
                    <RouterLink
                      :to="{ name: 'satker.pelacakan.show', params: { id: item.id } }"
                      class="btn btn--secondary btn--sm"
                      :aria-label="`Lihat status usulan ${item.namaLengkap}`"
                    >
                      <AppIcon name="eye" /> Lihat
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
