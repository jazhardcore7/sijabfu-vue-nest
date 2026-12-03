<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef, watch } from 'vue';
import { ApiError, apiPost, apiPut } from '../api/http';
import type { Pemeriksaan, VerifikasiData } from '../api/staff';
import { usePageData, useRoutePath } from '../api/usePageData';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import FileActions from '../components/FileActions.vue';
import FormField from '../components/FormField.vue';
import ModalDialog from '../components/ModalDialog.vue';
import PageState from '../components/PageState.vue';
import StatusBadge from '../components/StatusBadge.vue';
import StatusTimeline from '../components/StatusTimeline.vue';
import { useFlashStore } from '../stores/flash';

const path = useRoutePath((route) => `verifikasi/${String(route.params.id)}`);
const { data, error, load } = usePageData<VerifikasiData>(path, { notFoundPage: true });

const notice = ref<{ type: 'success' | 'error' | 'info'; message: string } | null>(
  useFlashStore().take(),
);
const errors = ref<Record<string, string[]>>({});
const errorMessages = computed(() => [...new Set(Object.values(errors.value).flat())]);
const busy = ref<'pemeriksaan' | 'keputusan' | null>(null);
const alerts = useTemplateRef('alerts');

/** Marks and notes by file id, as edited here. */
const marks = reactive<Record<number, { hasil: Pemeriksaan | null; catatan: string }>>({});
const catatan = ref('');
const confirming = reactive({ ms: false, tms: false });

watch(data, (current, previous) => {
  for (const { file } of current?.berkas ?? []) {
    if (file) marks[file.id] = { hasil: file.pemeriksaan, catatan: file.catatan ?? '' };
  }
  if (previous && previous.usulan.id !== current?.usulan.id) {
    catatan.value = '';
    notice.value = null;
  }
});

/** Only changed files are sent, so the marks of a colleague stay. */
const changedMarks = computed(() =>
  (data.value?.berkas ?? []).flatMap(({ file }) => {
    if (!file) return [];
    const { hasil, catatan } = marks[file.id];
    const note = catatan.trim();
    return hasil !== file.pemeriksaan || note !== (file.catatan ?? '')
      ? [{ id: file.id, hasil, catatan: note }]
      : [];
  }),
);

const details = computed(() => {
  const usulan = data.value?.usulan;
  if (!usulan) return [];
  return [
    ['Nama Lengkap', usulan.namaLengkap],
    ['NIP', usulan.nip],
    ['Jabatan Fungsional', usulan.jabatanFungsional],
    ['Jenis Usulan', usulan.jenisUsulan],
    ['Satuan Kerja', usulan.satuanKerja],
    ['Diajukan oleh', usulan.diajukanOleh],
    ['Email', usulan.email],
    ['Nomor Surat', usulan.nomorSurat],
    ['Hal Surat', usulan.halSurat],
    ['Hasil Verifikasi', usulan.hasilVerifikasi?.toUpperCase() ?? '-'],
    ['Catatan Terbaru', usulan.catatan || '-'],
  ];
});

/** One action at a time; its result gets the focus, so it is announced and in view. */
async function run(action: 'pemeriksaan' | 'keputusan', work: () => Promise<string>) {
  if (busy.value) return;
  busy.value = action;
  notice.value = null;
  errors.value = {};
  try {
    const message = await work();
    await load();
    notice.value = { type: 'success', message };
  } catch (reason) {
    if (reason instanceof ApiError && Object.keys(reason.errors).length > 0) {
      errors.value = reason.errors;
    } else {
      // Refused: the page may be out of date
      if (reason instanceof ApiError && [403, 404, 422].includes(reason.status)) await load();
      const message = reason instanceof Error ? reason.message : String(reason);
      notice.value = { type: 'error', message };
    }
  } finally {
    busy.value = null;
  }
  await nextTick();
  alerts.value?.focus();
}

async function saveMarks(): Promise<string> {
  const body = { pemeriksaan: changedMarks.value };
  return (await apiPut<{ message: string }>(`${path.value}/pemeriksaan`, body)).message;
}

/** Changed marks are saved first: they can be the reason for TMS. */
async function decide(hasil: 'ms' | 'tms') {
  confirming[hasil] = false;
  await run('keputusan', async () => {
    if (changedMarks.value.length > 0) await saveMarks();
    const body = { hasil, catatan: catatan.value };
    const { message } = await apiPost<{ message: string }>(`${path.value}/keputusan`, body);
    catatan.value = '';
    return message;
  });
}

/** The button disappears, so the focus goes to the marks of the same file. */
function clearMark(id: number, event: Event) {
  marks[id].hasil = null;
  (event.currentTarget as HTMLElement).closest('li')?.querySelector('input')?.focus();
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="search-check" /> Pemeriksaan Berkas</h1>
      <p class="page-header-desc">
        <RouterLink :to="{ name: 'verifikasi.index' }" class="link-back">
          <AppIcon name="arrow-left" /> Daftar Pegawai
        </RouterLink>
      </p>
    </div>

    <div ref="alerts" tabindex="-1" class="vb-alerts">
      <AppAlert v-if="notice" :type="notice.type" :data-section="`notice-${notice.type}`">
        {{ notice.message }}
      </AppAlert>
      <AppAlert v-if="errorMessages.length > 0" type="error" data-section="validation-errors">
        <ul class="alert-list">
          <li v-for="message in errorMessages" :key="message">{{ message }}</li>
        </ul>
      </AppAlert>
      <PageState :error="error" :loading="!data" @retry="load" />
    </div>

    <div v-if="data && !error" class="stack">
      <div class="card card--flush">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="file-text" /> Data Usulan</h2>
          <StatusBadge :status="data.usulan.statusKey" :label="data.usulan.statusLabel" />
        </div>
        <dl class="pb-detail-grid">
          <div v-for="[label, value] in details" :key="label" class="pb-detail-row">
            <dt class="pb-detail-label">{{ label }}</dt>
            <dd class="pb-detail-value">{{ value }}</dd>
          </div>
        </dl>
      </div>

      <form data-form="pemeriksaan" @submit.prevent="run('pemeriksaan', saveMarks)">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">
              <AppIcon name="file-text" /> Berkas Pegawai &amp; Pemeriksaan
            </h2>
            <span v-if="!data.canReview" class="card-subtitle">
              Pemeriksaan hanya dapat diubah saat status Verifikasi
            </span>
          </div>
          <ul class="vb-berkas-list">
            <li
              v-for="({ key, label, file }, i) in data.berkas"
              :key="key"
              class="vb-berkas-row"
              :data-berkas="key"
            >
              <div class="vb-berkas-main">
                <div class="vb-berkas-title">{{ i + 1 }}. {{ label }}</div>
                <template v-if="file">
                  <div class="cell-sub">{{ file.originalName }}</div>
                  <div class="vb-links">
                    <FileActions :id="file.id" type="berkas" :label="label" />
                  </div>
                </template>
                <span v-else class="badge-muted">Belum diunggah</span>
              </div>
              <template v-if="file && marks[file.id]">
                <div>
                  <fieldset class="segmented" :disabled="!data.canReview">
                    <legend class="sr-only">Hasil pemeriksaan {{ label }}</legend>
                    <label>
                      <input
                        v-model="marks[file.id].hasil"
                        type="radio"
                        :name="`hasil-${file.id}`"
                        value="sesuai"
                      />
                      <span><AppIcon name="check" /> Sesuai</span>
                    </label>
                    <label>
                      <input
                        v-model="marks[file.id].hasil"
                        type="radio"
                        :name="`hasil-${file.id}`"
                        value="perlu_perbaikan"
                      />
                      <span><AppIcon name="alert-triangle" /> Perlu perbaikan</span>
                    </label>
                  </fieldset>
                  <div v-if="data.canReview && marks[file.id].hasil">
                    <button
                      type="button"
                      class="btn btn--ghost btn--sm"
                      data-action="hapus-tanda"
                      :aria-label="`Hapus tanda ${label}`"
                      @click="clearMark(file.id, $event)"
                    >
                      Hapus tanda
                    </button>
                  </div>
                </div>
                <div class="vb-catatan">
                  <label :for="`catatan-berkas-${file.id}`" class="sr-only">
                    Catatan berkas {{ label }}
                  </label>
                  <input
                    :id="`catatan-berkas-${file.id}`"
                    v-model="marks[file.id].catatan"
                    type="text"
                    maxlength="1000"
                    class="vb-input"
                    placeholder="Catatan berkas (opsional)"
                    :disabled="!data.canReview"
                  />
                </div>
              </template>
            </li>
          </ul>
          <div v-if="data.canReview" class="card-footer form-actions">
            <button
              type="submit"
              class="btn btn--secondary"
              data-action="simpan-pemeriksaan"
              :disabled="busy !== null"
              :aria-busy="busy === 'pemeriksaan'"
            >
              <AppIcon name="save" /> Simpan Pemeriksaan
            </button>
          </div>
        </div>
      </form>

      <div v-if="data.canReview" class="card" data-section="keputusan">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="shield" /> Keputusan MS/TMS</h2>
        </div>
        <div class="card-body">
          <FormField
            id="catatanKeputusan"
            v-slot="{ aria }"
            label='Catatan untuk pegawai (wajib untuk TMS, kecuali ada berkas yang ditandai "Perlu perbaikan")'
            :error="errors.catatan?.[0]"
          >
            <textarea
              id="catatanKeputusan"
              v-model="catatan"
              v-bind="aria"
              maxlength="1000"
              class="vb-textarea"
            ></textarea>
          </FormField>
          <div class="form-actions">
            <button
              type="button"
              class="btn btn--primary"
              data-action="keputusan-ms"
              :disabled="busy !== null"
              :aria-busy="busy === 'keputusan'"
              @click="confirming.ms = true"
            >
              <AppIcon name="check-circle" /> MS — Memenuhi Syarat
            </button>
            <button
              type="button"
              class="btn btn--danger"
              data-action="keputusan-tms"
              :disabled="busy !== null"
              :aria-busy="busy === 'keputusan'"
              @click="confirming.tms = true"
            >
              <AppIcon name="alert-triangle" /> TMS — Perbaikan
            </button>
          </div>
        </div>
      </div>

      <ModalDialog v-model:open="confirming.ms" title="MS — Memenuhi Syarat" data-modal="ms">
        <strong>{{ data.usulan.namaLengkap }}</strong> — {{ data.usulan.jenisUsulan }}
        <template #footer>
          <button type="button" class="btn btn--secondary" @click="confirming.ms = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn--primary"
            data-action="konfirmasi-ms"
            @click="decide('ms')"
          >
            <AppIcon name="check-circle" /> MS — Memenuhi Syarat
          </button>
        </template>
      </ModalDialog>
      <ModalDialog v-model:open="confirming.tms" title="TMS — Perbaikan" data-modal="tms">
        <strong>{{ data.usulan.namaLengkap }}</strong> — {{ data.usulan.jenisUsulan }}
        <template #footer>
          <button type="button" class="btn btn--secondary" @click="confirming.tms = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn--danger"
            data-action="konfirmasi-tms"
            @click="decide('tms')"
          >
            <AppIcon name="alert-triangle" /> TMS — Perbaikan
          </button>
        </template>
      </ModalDialog>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="clock" /> Riwayat Status</h2>
        </div>
        <StatusTimeline :logs="data.logs" empty-text="Belum ada riwayat." />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Stays below the sticky navbar when the result gets the focus */
.vb-alerts {
  scroll-margin-top: 96px;
}
</style>
