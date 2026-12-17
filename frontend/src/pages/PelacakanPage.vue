<script setup lang="ts">
import { usePageData } from '../api/usePageData';
import type { PelacakanListData } from '../api/usulan';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import PageState from '../components/PageState.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { formatDate } from '../layouts/datetime';
import { useFlashStore } from '../stores/flash';

/** Every sent proposal of the pegawai, also those of an Admin Satker (PRD 5.4, FR-PU-6). */
const notice = useFlashStore().take();
const { data, error, load } = usePageData<PelacakanListData>('pelacakan');
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="activity" /> Pelacakan Status</h1>
      <p class="page-header-desc">
        Pantau status setiap usulan, unduh surat usulan, dan lihat sertifikat UKOM Anda
      </p>
    </div>

    <div class="stack">
      <AppAlert v-if="notice" :type="notice.type">{{ notice.message }}</AppAlert>
      <PageState :error="error" :loading="!data" @retry="load" />
      <AppAlert v-if="data && data.draf > 0" type="info" data-section="draf">
        Anda memiliki {{ data.draf }} draf usulan yang belum dikirim.
        <RouterLink :to="{ name: 'pengajuan' }">Lengkapi di Pengajuan Usulan</RouterLink>.
      </AppAlert>

      <div v-if="data && !error" class="card card--flush" data-section="pelacakan-pegawai">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="activity" /> Usulan Terkirim</h2>
          <span class="group-count" role="status">{{ data.data.length }} usulan</span>
        </div>

        <EmptyState v-if="data.data.length === 0" icon="inbox" title="Belum Ada Usulan">
          <template v-if="data.canSubmit">
            Anda belum mengirim usulan jabatan fungsional. Silakan lakukan Pengajuan Usulan terlebih
            dahulu.
          </template>
          <template v-else>Belum ada usulan yang diajukan Admin Satuan Kerja untuk Anda.</template>
          <template #action>
            <RouterLink v-if="data.canSubmit" :to="{ name: 'pengajuan' }" class="btn btn--primary">
              <AppIcon name="file-plus" /> Pengajuan Usulan
            </RouterLink>
          </template>
        </EmptyState>
        <div v-else class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">Jabatan &amp; Jenis Usulan</th>
                <th scope="col">Status</th>
                <th scope="col">Dikirim</th>
                <th scope="col"><span class="sr-only">Aksi</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in data.data" :key="item.id" :data-usulan="item.id">
                <td>
                  <div class="cell-strong">{{ item.jabatanFungsional }}</div>
                  <div class="cell-sub">{{ item.jenisUsulan }} · {{ item.nomorSurat }}</div>
                  <div v-if="!item.diajukanSendiri" class="cell-sub">
                    Diajukan oleh Admin Satuan Kerja
                  </div>
                </td>
                <td>
                  <StatusBadge :status="item.statusKey" :label="item.statusLabel" />
                  <div class="cell-sub">{{ item.progress }}% selesai</div>
                </td>
                <td class="cell-sub nowrap">{{ formatDate(item.submittedAt) }}</td>
                <td>
                  <RouterLink
                    :to="{ name: 'pelacakan-status.show', params: { id: item.id } }"
                    class="btn btn--secondary btn--sm"
                    data-action="lihat"
                    :aria-label="`Lihat status usulan ${item.jabatanFungsional} ${item.jenisUsulan}`"
                  >
                    <AppIcon name="eye" /> Lihat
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
