<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue';
import {
  buktiUrl,
  formatAngkaKredit,
  type AngkaKreditData,
  type SinkronResult,
} from '../api/angka-kredit';
import { ApiError, apiPost } from '../api/http';
import { usePageData } from '../api/usePageData';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import FormField from '../components/FormField.vue';
import PageState from '../components/PageState.vue';
import { formatDate, formatDateTime } from '../layouts/datetime';

/** Pelaporan Angka Kredit: own angka kredit from Harmonis and the yearly report. */
const { data, error, load } = usePageData<AngkaKreditData>('angka-kredit');

const notice = ref<{ type: 'success' | 'warning' | 'error'; message: string } | null>(null);
const syncing = ref(false);
const sending = ref(false);
const file = ref<File | null>(null);
const catatan = ref('');
const errors = ref<Record<string, string[]>>({});
const form = useTemplateRef('form');

const tanggal = (iso: string) => formatDate(iso).replace(/^0/, '');

async function sinkron() {
  if (syncing.value) return;
  syncing.value = true;
  notice.value = null;
  try {
    const result = await apiPost<SinkronResult>('angka-kredit/sinkron');
    notice.value = { type: result.ok ? 'success' : 'warning', message: result.message };
    if (result.ok) await load();
  } catch (reason) {
    notice.value = { type: 'error', message: messageOf(reason) };
  } finally {
    syncing.value = false;
  }
}

async function kirim() {
  if (sending.value) return;
  sending.value = true;
  notice.value = null;
  errors.value = {};
  const body = new FormData();
  body.set('catatan', catatan.value);
  if (file.value) body.set('bukti', file.value);
  try {
    const { message } = await apiPost<{ message: string }>('angka-kredit/laporan', body);
    notice.value = { type: 'success', message };
    file.value = null;
    catatan.value = '';
    await load();
  } catch (reason) {
    if (reason instanceof ApiError && Object.keys(reason.errors).length > 0) {
      errors.value = reason.errors;
      await nextTick();
      form.value?.querySelector<HTMLElement>('[aria-invalid]')?.focus();
    } else {
      notice.value = { type: 'error', message: messageOf(reason) };
      // Sent in another tab meanwhile: show it
      if (reason instanceof ApiError && reason.status === 422) await load();
    }
  } finally {
    sending.value = false;
  }
}

function pilihFile(event: Event) {
  file.value = (event.target as HTMLInputElement).files?.[0] ?? null;
}

function messageOf(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}
</script>

<template>
  <div class="ak-page">
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="clipboard-check" /> Pelaporan Angka Kredit</h1>
      <p class="page-header-desc">
        Pantau angka kredit Anda dari Harmonis dan kirim laporan angka kredit tahunan.
      </p>
    </div>

    <AppAlert v-if="notice" :type="notice.type" class="ak-notice" data-section="ak-notice">
      {{ notice.message }}
    </AppAlert>
    <PageState :error="error" :loading="!data" @retry="load" />

    <template v-if="data">
      <div class="ak-grid">
        <section class="dash-card ak-card" data-section="angka-kredit">
          <h2 class="ak-label">Angka Kredit Saya</h2>
          <template v-if="data.angkaKredit">
            <p class="ak-value" data-angka-kredit>
              {{ formatAngkaKredit(data.angkaKredit.nilai) }}
            </p>
            <span class="ak-sync-badge"
              ><span aria-hidden="true"></span> Sinkron dari Harmonis</span
            >
            <p class="ak-muted">
              Terakhir diperbarui: {{ formatDateTime(data.angkaKredit.syncedAt) }}
            </p>
          </template>
          <template v-else>
            <p class="ak-value ak-value--empty">-</p>
            <p class="ak-muted">
              Angka kredit belum disinkronkan. Ambil data terbaru dari Harmonis untuk mulai melapor.
            </p>
          </template>
          <button
            type="button"
            class="btn btn--secondary ak-sync-btn"
            data-action="sinkron"
            :disabled="syncing"
            :aria-busy="syncing"
            @click="sinkron"
          >
            <AppIcon name="refresh" /> Sinkron Ulang dari Harmonis
          </button>
        </section>

        <section class="dash-card ak-card" data-section="laporan-tahun-ini">
          <h2 class="ak-label">Laporan Tahun {{ data.tahun }}</h2>

          <div v-if="data.laporanTahunIni" class="ak-sent" data-state="terkirim">
            <span class="status-badge" data-status="selesai">
              <AppIcon name="check-circle" /> Terkirim
            </span>
            <dl class="ak-kv">
              <dt>Angka kredit dilaporkan</dt>
              <dd>{{ formatAngkaKredit(data.laporanTahunIni.angkaKredit) }}</dd>
              <dt>Dikirim</dt>
              <dd>{{ formatDateTime(data.laporanTahunIni.submittedAt) }}</dd>
              <dt>Bukti</dt>
              <dd class="ak-file">{{ data.laporanTahunIni.buktiName }}</dd>
              <template v-if="data.laporanTahunIni.catatan">
                <dt>Catatan</dt>
                <dd class="ak-file">{{ data.laporanTahunIni.catatan }}</dd>
              </template>
            </dl>
            <div class="ak-actions">
              <a
                class="btn btn--secondary btn--sm"
                :href="buktiUrl(data.tahun, 'preview')"
                target="_blank"
                rel="noopener"
              >
                <AppIcon name="eye" /> Preview
              </a>
              <a class="btn btn--secondary btn--sm" :href="buktiUrl(data.tahun, 'download')">
                <AppIcon name="download" /> Unduh
              </a>
            </div>
          </div>

          <form
            v-else
            ref="form"
            class="ak-form"
            data-form="laporan-angka-kredit"
            @submit.prevent="kirim"
          >
            <AppAlert v-if="!data.angkaKredit" type="warning">
              Sinkronkan angka kredit dari Harmonis sebelum mengirim laporan.
            </AppAlert>
            <p v-else class="ak-muted">
              Angka kredit yang dilaporkan:
              <strong class="ak-strong">{{ formatAngkaKredit(data.angkaKredit.nilai) }}</strong>
            </p>
            <FormField
              id="ak-bukti"
              v-slot="{ aria }"
              label="Bukti laporan (PDF)"
              required
              :error="errors.bukti?.[0]"
            >
              <input
                id="ak-bukti"
                v-bind="aria"
                type="file"
                accept="application/pdf,.pdf"
                class="slot-file"
                required
                :disabled="!data.angkaKredit"
                @change="pilihFile"
              />
              <span class="field-hint">Format PDF, maksimal {{ data.maxMb }} MB.</span>
            </FormField>
            <FormField
              id="ak-catatan"
              v-slot="{ aria }"
              label="Catatan (opsional)"
              :error="errors.catatan?.[0]"
            >
              <textarea
                id="ak-catatan"
                v-model="catatan"
                v-bind="aria"
                rows="3"
                maxlength="1000"
                :disabled="!data.angkaKredit"
              ></textarea>
            </FormField>
            <button
              type="submit"
              class="btn btn--primary"
              data-action="kirim-laporan"
              :disabled="!data.angkaKredit || sending"
              :aria-busy="sending"
            >
              <AppIcon name="send" /> Kirim Laporan
            </button>
          </form>
        </section>
      </div>

      <section class="dash-card ak-card" data-section="riwayat-laporan">
        <h2 class="ak-heading">Riwayat Laporan</h2>
        <div v-if="data.riwayat.length" class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">Tahun</th>
                <th scope="col">Angka Kredit</th>
                <th scope="col">Dikirim</th>
                <th scope="col">Status</th>
                <th scope="col">Bukti</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in data.riwayat" :key="item.tahun" :data-tahun="item.tahun">
                <td>
                  <strong>{{ item.tahun }}</strong>
                </td>
                <td>{{ formatAngkaKredit(item.angkaKredit) }}</td>
                <td>{{ tanggal(item.submittedAt) }}</td>
                <td><span class="status-badge" data-status="selesai">Terkirim</span></td>
                <td>
                  <a
                    class="btn btn--ghost btn--sm"
                    :href="buktiUrl(item.tahun, 'preview')"
                    target="_blank"
                    rel="noopener"
                    :aria-label="`Preview bukti laporan ${item.tahun}`"
                  >
                    <AppIcon name="eye" /> Preview
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState v-else icon="inbox" title="Belum ada laporan">
          Laporan yang Anda kirim tampil di sini per tahun.
        </EmptyState>
      </section>
    </template>
  </div>
</template>

<style scoped>
.ak-page {
  max-width: 1240px;
}
.ak-notice {
  margin-bottom: var(--sp-4);
}
.ak-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  gap: var(--sp-6);
  margin-bottom: var(--sp-6);
}
.ak-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sp-3);
  padding: var(--sp-6);
}
.ak-label {
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  color: var(--c-text-2);
}
.ak-heading {
  font-size: var(--fs-lg);
  font-weight: var(--fw-semibold);
  color: var(--c-text);
}
.ak-value {
  font-size: 40px;
  font-weight: var(--fw-bold);
  line-height: 1.1;
  color: var(--c-text);
  font-variant-numeric: tabular-nums;
}
.ak-value--empty {
  color: var(--c-text-faint);
}
.ak-sync-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: var(--r-pill);
  background: var(--c-success-bg);
  color: var(--c-success);
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
}
.ak-sync-badge span {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}
.ak-muted {
  font-size: var(--fs-sm);
  color: var(--c-text-muted);
}
.ak-strong {
  color: var(--c-text);
}
.ak-sync-btn {
  margin-top: auto;
}
.ak-sent,
.ak-form {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sp-3);
  width: 100%;
}
.ak-form .field {
  width: 100%;
  margin-bottom: 0;
}
.ak-form textarea {
  width: 100%;
}
.ak-kv {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: var(--sp-2) var(--sp-4);
  font-size: var(--fs-sm);
}
.ak-kv dt {
  color: var(--c-text-muted);
}
.ak-kv dd {
  font-weight: var(--fw-semibold);
  color: var(--c-text);
}
.ak-file {
  overflow-wrap: anywhere;
}
.ak-actions {
  display: flex;
  gap: var(--sp-2);
  flex-wrap: wrap;
}
.ak-card .table-wrap {
  width: 100%;
}
@media (max-width: 900px) {
  .ak-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 640px) {
  .ak-grid {
    gap: var(--sp-4);
    margin-bottom: var(--sp-4);
  }
  .ak-card {
    padding: var(--sp-4);
  }
  .ak-value {
    font-size: 32px;
  }
  .ak-kv {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
  .ak-kv dd {
    margin-bottom: var(--sp-2);
  }
}
</style>
