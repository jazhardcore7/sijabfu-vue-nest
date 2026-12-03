<script setup lang="ts">
import type { OwnUsulanListData } from '../api/satker';
import { useListPath, usePageData } from '../api/usePageData';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import ListFilterBar from '../components/ListFilterBar.vue';
import PageState from '../components/PageState.vue';
import PaginationNav from '../components/PaginationNav.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { useFlashStore } from '../stores/flash';

/** Proposals this Admin Satker submitted, drafts included (FR-SATKER-14). */
const notice = useFlashStore().take();
const { data, error, load } = usePageData<OwnUsulanListData>(useListPath('satker/usulan'));
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="file-plus" /> Pengajuan Usulan</h1>
      <p class="page-header-desc">
        Usulan jabatan fungsional yang Anda ajukan untuk pegawai di satuan kerja Anda
      </p>
    </div>

    <div class="stack">
      <AppAlert v-if="notice" :type="notice.type">{{ notice.message }}</AppAlert>
      <PageState :error="error" :loading="!data" @retry="load" />

      <div v-if="data" class="card card--flush" data-section="daftar-usulan-satker">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="file-text" /> Usulan yang Anda Ajukan</h2>
          <RouterLink
            :to="{ name: 'satker.pengajuan.pilih-pegawai' }"
            class="btn btn--primary btn--sm"
            data-action="usulan-baru"
          >
            <AppIcon name="file-plus" /> Usulan Baru
          </RouterLink>
        </div>

        <ListFilterBar
          :filters="data.filters"
          prefix="usulan"
          apply-label="Terapkan"
          reset-label="Reset"
        />

        <template v-if="!error">
          <EmptyState v-if="data.data.length === 0" icon="file-plus" title="Belum ada usulan.">
            Pilih pegawai di satuan kerja Anda untuk membuat usulan baru.
            <template #action>
              <RouterLink :to="{ name: 'satker.pengajuan.pilih-pegawai' }" class="btn btn--primary">
                <AppIcon name="file-plus" /> Usulan Baru
              </RouterLink>
            </template>
          </EmptyState>
          <div v-else class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Pegawai</th>
                  <th>Satuan Kerja</th>
                  <th>Jenis Usulan</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in data.data" :key="item.id" :data-usulan="item.id">
                  <td>
                    <div class="cell-strong">{{ item.namaLengkap }}</div>
                    <div class="cell-sub">NIP {{ item.nip }}</div>
                  </td>
                  <td class="cell-sub">{{ item.satuanKerja }}</td>
                  <td class="cell-sub">{{ item.jenisUsulan }}</td>
                  <td><StatusBadge :status="item.statusKey" :label="item.statusLabel" /></td>
                  <td class="nowrap">
                    <RouterLink
                      :to="{ name: 'satker.pengajuan.edit', params: { id: item.id } }"
                      class="btn btn--secondary btn--sm"
                      :aria-label="`${item.editable ? 'Ubah' : 'Lihat'} usulan ${item.namaLengkap}`"
                    >
                      <AppIcon :name="item.editable ? 'pencil' : 'eye'" />
                      {{ item.editable ? 'Ubah' : 'Lihat' }}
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
