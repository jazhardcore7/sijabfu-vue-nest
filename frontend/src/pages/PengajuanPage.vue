<script setup lang="ts">
import { usePageData } from '../api/usePageData';
import type { PengajuanListData } from '../api/usulan';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import PageState from '../components/PageState.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { formatDate } from '../layouts/datetime';
import { useFlashStore } from '../stores/flash';

/** Own proposals of the pegawai; many may run at once (FR-PU-6). */
const notice = useFlashStore().take();
const { data, error, load } = usePageData<PengajuanListData>('pengajuan');
</script>

<template>
  <div>
    <div class="page-header pj-header">
      <div>
        <h1 class="page-header-title"><AppIcon name="file-plus" /> Pengajuan Usulan</h1>
        <p class="page-header-desc">
          Entri data, upload berkas persyaratan, lalu kirim usulan jabatan fungsional Anda. Anda
          dapat memiliki lebih dari satu usulan.
        </p>
      </div>
      <RouterLink
        v-if="data?.canCreate"
        :to="{ name: 'pengajuan.create' }"
        class="btn btn--primary"
        data-action="usulan-baru"
      >
        <AppIcon name="plus" /> Ajukan Usulan Baru
      </RouterLink>
    </div>

    <div class="stack">
      <AppAlert v-if="notice" :type="notice.type">{{ notice.message }}</AppAlert>
      <PageState :error="error" :loading="!data" @retry="load" />

      <div v-if="data && !error" class="card card--flush" data-section="usulan-saya">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="file-text" /> Usulan Saya</h2>
          <span class="group-count" role="status">{{ data.data.length }} usulan</span>
        </div>

        <EmptyState
          v-if="data.data.length === 0"
          icon="file-plus"
          title="Belum ada usulan"
          data-section="belum-ada-usulan"
        >
          Anda belum membuat usulan. Klik "Ajukan Usulan Baru" untuk mengisi formulir dan mengunggah
          berkas persyaratan.
        </EmptyState>
        <div v-else class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">Jabatan &amp; Jenis Usulan</th>
                <th scope="col">Nomor Surat</th>
                <th scope="col">Status</th>
                <th scope="col">Diperbarui</th>
                <th scope="col"><span class="sr-only">Aksi</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in data.data" :key="item.id" :data-usulan="item.id">
                <td>
                  <div class="cell-strong">{{ item.jabatanFungsional }}</div>
                  <div class="cell-sub">{{ item.jenisUsulan }}</div>
                  <div v-if="item.submittedByOther" class="cell-sub">
                    Diajukan oleh Admin Satuan Kerja
                  </div>
                </td>
                <td class="cell-sub">{{ item.nomorSurat }}</td>
                <td><StatusBadge :status="item.statusKey" :label="item.statusLabel" /></td>
                <td class="cell-sub nowrap">{{ formatDate(item.updatedAt) }}</td>
                <td class="nowrap">
                  <RouterLink
                    :to="{ name: 'pengajuan.edit', params: { id: item.id } }"
                    class="btn btn--sm"
                    :class="item.editable ? 'btn--primary' : 'btn--secondary'"
                    :data-action="item.editable ? 'lengkapi' : 'lihat'"
                    :aria-label="`${item.editable ? 'Lengkapi' : 'Lihat'} usulan ${item.jabatanFungsional} ${item.jenisUsulan}`"
                  >
                    <AppIcon :name="item.editable ? 'pencil' : 'eye'" />
                    {{ item.editable ? 'Lengkapi' : 'Lihat' }}
                  </RouterLink>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pj-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--sp-4);
}
</style>
