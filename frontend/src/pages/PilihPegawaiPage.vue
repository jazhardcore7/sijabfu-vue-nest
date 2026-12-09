<script setup lang="ts">
import type { PegawaiListData } from '../api/satker';
import { useListPath, usePageData } from '../api/usePageData';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import ListFilterBar from '../components/ListFilterBar.vue';
import PageState from '../components/PageState.vue';
import PaginationNav from '../components/PaginationNav.vue';
import { useFlashStore } from '../stores/flash';

/** Pegawai in scope; one with an active proposal cannot be picked (FR-SATKER-8). */
const notice = useFlashStore().take();
const { data, error, load } = usePageData<PegawaiListData>(useListPath('satker/pegawai'));
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="users" /> Pilih Pegawai</h1>
      <p class="page-header-desc">
        Pegawai Provinsi dan Kabupaten/Kota di Provinsi {{ data?.provinsi ?? '-' }}. Seorang pegawai
        dapat memiliki beberapa usulan aktif, asalkan jabatan fungsional atau jenis usulannya
        berbeda.
      </p>
    </div>

    <div class="stack">
      <AppAlert v-if="notice" :type="notice.type">{{ notice.message }}</AppAlert>
      <PageState :error="error" :loading="!data" @retry="load" />
      <AppAlert v-if="data && !data.provinsi" type="warning" data-section="provinsi-kosong">
        Provinsi akun Anda belum diisi. Hubungi Super Admin.
      </AppAlert>

      <div v-if="data" class="card card--flush" data-section="pilih-pegawai">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="users" /> Pegawai</h2>
          <span v-if="!error" class="group-count" role="status">{{ data.meta.total }} pegawai</span>
        </div>

        <ListFilterBar :filters="{}" prefix="pegawai" apply-label="Cari" reset-label="Reset">
          <RouterLink :to="{ name: 'satker.pengajuan.index' }" class="btn btn--ghost">
            <AppIcon name="arrow-left" /> Kembali
          </RouterLink>
        </ListFilterBar>

        <template v-if="!error">
          <EmptyState
            v-if="data.data.length === 0"
            icon="users"
            title="Tidak ada pegawai dalam cakupan Anda."
          >
            Pegawai muncul di sini bila satuan kerjanya Provinsi atau Kabupaten/Kota di provinsi
            Anda.
          </EmptyState>
          <div v-else class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Nama &amp; NIP</th>
                  <th>Jabatan</th>
                  <th>Satuan Kerja</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in data.data" :key="item.id" :data-pegawai="item.id">
                  <td>
                    <div class="cell-strong">{{ item.name }}</div>
                    <div class="cell-sub">NIP {{ item.nip }}</div>
                  </td>
                  <td class="cell-sub">{{ item.jabatan ?? '-' }}</td>
                  <td class="cell-sub">
                    {{ item.unitKerja ?? '-' }} ({{
                      [item.satkerLabel, item.satkerKode].filter(Boolean).join(' ')
                    }})
                  </td>
                  <td class="nowrap">
                    <span
                      v-if="item.activeCount > 0"
                      class="badge-muted pp-aktif"
                      data-section="usulan-aktif"
                    >
                      {{ item.activeCount }} usulan aktif
                    </span>
                    <RouterLink
                      :to="{ name: 'satker.pengajuan.create', params: { pegawaiId: item.id } }"
                      class="btn btn--primary btn--sm"
                      data-action="ajukan"
                      :aria-label="`Ajukan usulan untuk ${item.name}`"
                    >
                      <AppIcon name="file-plus" /> Ajukan
                    </RouterLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <PaginationNav class="card-footer" :meta="data.meta" noun="pegawai" />
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pp-aktif {
  margin-right: var(--sp-2);
}
</style>
