<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue';
import { formatAngkaKredit, type LaporanStatus } from '../api/angka-kredit';
import { ApiError, apiPost } from '../api/http';
import {
  laporanApi,
  laporanBuktiUrl,
  type LaporanReviewDetailData,
} from '../api/laporan-angka-kredit';
import { usePageData, useRoutePath } from '../api/usePageData';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import FormField from '../components/FormField.vue';
import PageState from '../components/PageState.vue';
import { formatDateTime } from '../layouts/datetime';
import type { Flash } from '../stores/flash';

/** One yearly report: angka kredit, note and proof, and the review (read-only with `satker`). */
const props = defineProps<{ satker?: boolean }>();
const path = useRoutePath((route) => `${laporanApi(props.satker)}/${String(route.params.id)}`);
const listRoute = props.satker ? 'satker.angka-kredit.index' : 'laporan-ak.index';
const { data, error, load } = usePageData<LaporanReviewDetailData>(path, { notFoundPage: true });

const STATUS_COLOR: Record<LaporanStatus, string> = {
  terkirim: 'verifikasi',
  diterima: 'selesai',
  perbaikan: 'perbaikan',
};

const hasil = ref<'diterima' | 'perbaikan'>('diterima');
const catatan = ref('');
const errors = ref<Record<string, string[]>>({});
const notice = ref<Flash | null>(null);
const busy = ref(false);
const form = useTemplateRef('form');

const ukuran = computed(() =>
  data.value ? `${Math.max(1, Math.round(data.value.buktiSize / 1024))} KB` : '',
);

async function simpan() {
  if (busy.value || !data.value) return;
  busy.value = true;
  errors.value = {};
  notice.value = null;
  try {
    const { message } = await apiPost<{ message: string }>(
      `laporan-angka-kredit/${data.value.id}/review`,
      { hasil: hasil.value, catatan: catatan.value },
    );
    notice.value = { type: 'success', message };
    catatan.value = '';
    await load();
  } catch (reason) {
    if (reason instanceof ApiError && Object.keys(reason.errors).length > 0) {
      errors.value = reason.errors;
      await nextTick();
      form.value?.querySelector<HTMLElement>('[aria-invalid]')?.focus();
    } else {
      notice.value = {
        type: 'error',
        message: reason instanceof Error ? reason.message : String(reason),
      };
      // Reviewed by a colleague meanwhile: show it
      if (reason instanceof ApiError && reason.status === 422) await load();
    }
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="lak-detail">
    <div class="page-header">
      <RouterLink :to="{ name: listRoute }" class="link-arrow lak-back">
        <AppIcon name="arrow-left" /> Kembali ke daftar laporan
      </RouterLink>
      <h1 class="page-header-title"><AppIcon name="clipboard-check" /> Detail Laporan</h1>
    </div>

    <div class="stack">
      <AppAlert v-if="notice" :type="notice.type" data-section="review-notice">
        {{ notice.message }}
      </AppAlert>
      <PageState :error="error" :loading="!data" @retry="load" />

      <div v-if="data" class="lak-grid">
        <section class="card" data-section="laporan">
          <div class="card-header">
            <h2 class="card-title">Laporan Tahun {{ data.tahun }}</h2>
            <span class="status-badge" :data-status="STATUS_COLOR[data.status]" data-review-status>
              {{ data.statusLabel }}
            </span>
          </div>
          <div class="card-body">
            <dl class="lak-kv">
              <dt>Nama</dt>
              <dd>{{ data.nama }}</dd>
              <dt>NIP</dt>
              <dd>{{ data.nip }}</dd>
              <dt>Jabatan</dt>
              <dd>{{ data.jabatan ?? '-' }}</dd>
              <dt>Satuan Kerja</dt>
              <dd>{{ data.unitKerja ?? data.satker }}</dd>
              <dt>Angka Kredit</dt>
              <dd class="lak-value" data-angka-kredit>{{ formatAngkaKredit(data.angkaKredit) }}</dd>
              <dt>Dikirim</dt>
              <dd>{{ formatDateTime(data.submittedAt) }}</dd>
              <dt>Catatan Pegawai</dt>
              <dd class="lak-text" data-section="catatan-pegawai">{{ data.catatan ?? '-' }}</dd>
            </dl>
          </div>
          <div class="card-footer lak-bukti" data-section="bukti">
            <span class="lak-file"
              ><AppIcon name="file-text" /> {{ data.buktiName }} ({{ ukuran }})</span
            >
            <span class="lak-actions">
              <a
                class="btn btn--secondary btn--sm"
                :href="laporanBuktiUrl(data.id, 'preview', satker)"
                target="_blank"
                rel="noopener"
                data-action="preview-bukti"
              >
                <AppIcon name="eye" /> Preview
              </a>
              <a
                class="btn btn--secondary btn--sm"
                :href="laporanBuktiUrl(data.id, 'download', satker)"
                data-action="unduh-bukti"
              >
                <AppIcon name="download" /> Unduh
              </a>
            </span>
          </div>
        </section>

        <section class="card" data-section="review">
          <div class="card-header">
            <h2 class="card-title">Review</h2>
          </div>
          <div class="card-body">
            <form
              v-if="data.canReview"
              ref="form"
              class="lak-form"
              data-form="review"
              @submit.prevent="simpan"
            >
              <fieldset class="lak-choices">
                <legend class="lak-legend">Hasil review</legend>
                <label class="lak-choice">
                  <input v-model="hasil" type="radio" name="hasil" value="diterima" />
                  Diterima
                </label>
                <label class="lak-choice">
                  <input v-model="hasil" type="radio" name="hasil" value="perbaikan" />
                  Perlu Perbaikan
                </label>
              </fieldset>
              <FormField
                id="lak-catatan"
                v-slot="{ aria }"
                :label="hasil === 'perbaikan' ? 'Catatan untuk pegawai' : 'Catatan (opsional)'"
                :required="hasil === 'perbaikan'"
                :error="errors.catatan?.[0]"
              >
                <textarea
                  id="lak-catatan"
                  v-model="catatan"
                  v-bind="aria"
                  class="vb-textarea"
                  rows="4"
                  maxlength="1000"
                  :required="hasil === 'perbaikan'"
                ></textarea>
              </FormField>
              <button
                type="submit"
                class="btn btn--primary"
                data-action="simpan-review"
                :disabled="busy"
                :aria-busy="busy"
              >
                <AppIcon name="check" /> Simpan Review
              </button>
            </form>
            <dl v-else class="lak-kv" data-section="hasil-review">
              <dt>Hasil</dt>
              <dd>{{ data.statusLabel }}</dd>
              <dt>Direview oleh</dt>
              <dd>{{ data.reviewedBy ?? '-' }}</dd>
              <dt>Waktu review</dt>
              <dd>{{ data.reviewedAt ? formatDateTime(data.reviewedAt) : '-' }}</dd>
              <dt>Catatan</dt>
              <dd class="lak-text">{{ data.reviewCatatan ?? '-' }}</dd>
            </dl>
            <p v-if="!data.canReview && data.status === 'perbaikan'" class="lak-muted">
              Menunggu pegawai mengirim ulang laporan dengan bukti baru.
            </p>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lak-back {
  margin: 0 0 var(--sp-3);
}
.lak-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  gap: var(--sp-6);
  align-items: start;
}
.lak-grid .card + .card {
  margin-top: 0;
}
.lak-kv {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: var(--sp-3) var(--sp-5);
  font-size: var(--fs-sm);
}
.lak-kv dt {
  color: var(--c-text-muted);
}
.lak-kv dd {
  font-weight: var(--fw-semibold);
  color: var(--c-text);
  overflow-wrap: anywhere;
}
.lak-value {
  font-size: var(--fs-xl);
}
.lak-text {
  font-weight: var(--fw-regular) !important;
  white-space: pre-line;
}
.lak-bukti {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--sp-3);
  flex-wrap: wrap;
}
.lak-file {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-width: 0;
  font-size: var(--fs-sm);
  overflow-wrap: anywhere;
}
.lak-actions {
  display: flex;
  gap: var(--sp-2);
}
.lak-form {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sp-4);
}
.lak-form .field,
.lak-form textarea {
  width: 100%;
  margin-bottom: 0;
}
.lak-choices {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2) var(--sp-5);
  margin: 0;
  padding: 0;
  border: none;
}
.lak-legend {
  width: 100%;
  margin-bottom: var(--sp-2);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--c-text-2);
}
.lak-choice {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-height: var(--touch);
  font-size: var(--fs-sm);
}
.lak-muted {
  margin-top: var(--sp-3);
  font-size: var(--fs-sm);
  color: var(--c-text-muted);
}
@media (max-width: 900px) {
  .lak-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--sp-4);
  }
}
@media (max-width: 640px) {
  .lak-kv {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
  .lak-kv dd {
    margin-bottom: var(--sp-2);
  }
}
</style>
