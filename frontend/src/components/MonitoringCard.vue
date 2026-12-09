<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef } from 'vue';
import { ApiError, apiPost } from '../api/http';
import type { MonitoringItem } from '../api/staff';
import { fileUrl } from '../api/usulan';
import { formatDateTime } from '../layouts/datetime';
import { useAuthStore } from '../stores/auth';
import AppIcon from './AppIcon.vue';
import ModalDialog from './ModalDialog.vue';
import TrackerSteps from './TrackerSteps.vue';

/** One proposal on Monitoring with its next step (FR-MON-4) and the rollback (FR-MON-5). */
const props = defineProps<{ item: MonitoringItem }>();

/** `refresh`: the proposal changed, or this card was out of date. */
const emit = defineEmits<{
  done: [result: { type: 'success' | 'error'; message: string; refresh: boolean }];
}>();

type Action = 'tetapkan' | 'selesaikan' | 'rollback';

const DOCUMENTS = {
  disetujui: { action: 'tetapkan', field: 'surat' },
  ditetapkan: { action: 'selesaikan', field: 'sertifikat' },
} as const;

const busy = ref<Action | null>(null);
const errors = ref<Record<string, string[]>>({});
const file = ref<File | null>(null);
const texts = reactive({ catatan: '', hasilUkom: '' });
const rollback = reactive({ open: false, keStatus: '', alasan: '' });
const card = useTemplateRef('card');

/** Stage 3: Pimpinan reads only; the server refuses the actions and the files. */
const bacaSaja = useAuthStore().user?.role === 'pimpinan';

const initials = computed(() => [...props.item.namaLengkap].slice(0, 2).join('').toUpperCase());
const step = computed(() =>
  props.item.statusKey === 'disetujui' || props.item.statusKey === 'ditetapkan'
    ? DOCUMENTS[props.item.statusKey]
    : null,
);

function aria(field: string) {
  return errors.value[field]
    ? { 'aria-invalid': true, 'aria-describedby': `${field}-${props.item.id}-error` }
    : {};
}

/** An invalid field is shown here; every other result goes to the page. */
async function send(action: Action, body: object) {
  if (busy.value) return;
  busy.value = action;
  errors.value = {};
  try {
    const url = `monitoring/${props.item.id}/${action}`;
    const { message } = await apiPost<{ message: string }>(url, body);
    file.value = null;
    Object.assign(texts, { catatan: '', hasilUkom: '' });
    Object.assign(rollback, { open: false, alasan: '' });
    emit('done', { type: 'success', message, refresh: true });
  } catch (reason) {
    if (reason instanceof ApiError && Object.keys(reason.errors).length > 0) {
      errors.value = reason.errors;
      await nextTick();
      card.value?.querySelector<HTMLElement>('[aria-invalid]')?.focus();
    } else {
      rollback.open = false;
      const message = reason instanceof Error ? reason.message : String(reason);
      const refresh = reason instanceof ApiError && [403, 404, 422].includes(reason.status);
      emit('done', { type: 'error', message, refresh });
    }
  } finally {
    busy.value = null;
  }
}

function sendDocument() {
  if (!step.value) return;
  const body = new FormData();
  if (file.value) body.set(step.value.field, file.value);
  body.set('catatan', texts.catatan);
  if (step.value.action === 'selesaikan') body.set('hasilUkom', texts.hasilUkom);
  void send(step.value.action, body);
}

function openRollback() {
  errors.value = {};
  rollback.keStatus = props.item.rollbackTo[0].value;
  rollback.open = true;
}
</script>

<template>
  <article ref="card" class="usulan-item-card" :data-usulan="item.id">
    <header class="mon-card-top">
      <div class="mon-card-who">
        <span class="tim-avatar" aria-hidden="true">{{ initials }}</span>
        <div class="min-w-0">
          <h2 class="mon-name">{{ item.namaLengkap }}</h2>
          <div class="cell-sub"><strong>NIP:</strong> {{ item.nip }} · {{ item.satuanKerja }}</div>
          <div class="cell-sub"><strong>Diajukan oleh:</strong> {{ item.diajukanOleh }}</div>
        </div>
      </div>
      <div class="mon-card-badges">
        <span class="status-badge" :data-status="item.statusKey">
          {{ item.statusLabel }} ({{ item.progress }}%)
        </span>
      </div>
    </header>

    <div class="mon-card-body" :class="{ 'mon-card-body--baca': bacaSaja }">
      <div class="min-w-0">
        <dl class="dossier-grid">
          <div>
            <dt>Jabatan Fungsional</dt>
            <dd>{{ item.jabatanFungsional }}</dd>
          </div>
          <div>
            <dt>Jenis Usulan</dt>
            <dd>{{ item.jenisUsulan }}</dd>
          </div>
          <div>
            <dt>Hasil Verifikasi</dt>
            <dd>{{ item.hasilVerifikasi?.toUpperCase() ?? '-' }}</dd>
          </div>
          <div class="dossier-wide">
            <dt>Nomor / Hal Surat</dt>
            <dd>{{ item.nomorSurat }} — {{ item.halSurat }}</dd>
          </div>
          <div>
            <dt>Dikirim</dt>
            <dd>{{ formatDateTime(item.submittedAt) }}</dd>
          </div>
        </dl>

        <TrackerSteps class="mon-tracker" :steps="item.stages" />

        <div v-if="item.catatan" class="cell-note">
          <strong>Catatan terbaru:</strong> {{ item.catatan }}
        </div>

        <div
          v-if="(!bacaSaja && (item.hasSurat || item.hasSertifikat)) || item.hasilUkom"
          class="mon-doc-links"
        >
          <a
            v-if="item.hasSurat && !bacaSaja"
            class="btn btn--secondary btn--sm"
            :href="fileUrl('surat', item.id, 'preview')"
            target="_blank"
            rel="noopener"
            data-action="preview-surat"
          >
            <AppIcon name="file-text" /> Surat Usulan
          </a>
          <a
            v-if="item.hasSertifikat && !bacaSaja"
            class="btn btn--secondary btn--sm"
            :href="fileUrl('sertifikat', item.id, 'preview')"
            target="_blank"
            rel="noopener"
            data-action="preview-sertifikat"
          >
            <AppIcon name="shield" /> Sertifikat UKOM
          </a>
          <span v-if="item.hasilUkom" class="cell-sub">
            Hasil UKOM: <strong>{{ item.hasilUkom }}</strong>
          </span>
        </div>
      </div>

      <div v-if="!bacaSaja" class="control-panel-box">
        <h3 class="control-panel-title"><AppIcon name="pencil" /> Update Status</h3>

        <template v-if="item.statusKey === 'verifikasi' || item.statusKey === 'perbaikan'">
          <RouterLink
            :to="{ name: 'verifikasi.show', params: { id: item.id } }"
            class="btn btn--primary btn--block"
            data-action="ke-verifikasi"
          >
            <AppIcon name="search-check" /> Verifikasi Berkas
          </RouterLink>
          <p class="mon-hint">
            {{
              item.statusKey === 'perbaikan'
                ? 'Menunggu pegawai memperbaiki dan mengirim ulang berkas.'
                : 'Keputusan MS/TMS dilakukan di halaman Verifikasi Berkas.'
            }}
          </p>
        </template>

        <form
          v-else-if="step"
          :key="step.action"
          class="mon-action-form"
          :data-form="step.action"
          @submit.prevent="sendDocument"
        >
          <label class="field-label" :for="`${step.field}-${item.id}`">
            {{
              step.field === 'surat'
                ? 'Upload Surat Usulan (PDF):'
                : 'Upload Sertifikat UKOM (PDF):'
            }}
          </label>
          <input
            :id="`${step.field}-${item.id}`"
            v-bind="aria(step.field)"
            type="file"
            accept="application/pdf,.pdf"
            class="slot-file"
            required
            @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null"
          />
          <div
            v-if="errors[step.field]"
            :id="`${step.field}-${item.id}-error`"
            class="field-error"
            role="alert"
          >
            {{ errors[step.field][0] }}
          </div>
          <template v-if="step.action === 'selesaikan'">
            <label class="sr-only" :for="`hasilUkom-${item.id}`">Hasil UKOM (opsional)</label>
            <input
              :id="`hasilUkom-${item.id}`"
              v-model="texts.hasilUkom"
              v-bind="aria('hasilUkom')"
              type="text"
              maxlength="1000"
              class="vb-input"
              placeholder="Hasil UKOM (opsional)"
            />
            <div
              v-if="errors.hasilUkom"
              :id="`hasilUkom-${item.id}-error`"
              class="field-error"
              role="alert"
            >
              {{ errors.hasilUkom[0] }}
            </div>
          </template>
          <label class="sr-only" :for="`catatan-${item.id}`"
            >Catatan untuk pegawai (opsional)</label
          >
          <input
            :id="`catatan-${item.id}`"
            v-model="texts.catatan"
            v-bind="aria('catatan')"
            type="text"
            maxlength="1000"
            class="vb-input"
            placeholder="Catatan untuk pegawai (opsional)"
          />
          <div
            v-if="errors.catatan"
            :id="`catatan-${item.id}-error`"
            class="field-error"
            role="alert"
          >
            {{ errors.catatan[0] }}
          </div>
          <button
            type="submit"
            class="btn btn--primary btn--block"
            :disabled="busy !== null"
            :aria-busy="busy === step.action"
          >
            <template v-if="step.action === 'tetapkan'">
              <AppIcon name="file-text" /> Tetapkan
            </template>
            <template v-else><AppIcon name="check-circle" /> Selesai</template>
          </button>
        </form>
        <p v-else class="mon-hint">Usulan telah selesai.</p>

        <template v-if="item.rollbackTo.length > 0">
          <button
            type="button"
            class="btn btn--secondary btn--block"
            data-action="rollback"
            :disabled="busy !== null"
            @click="openRollback"
          >
            <AppIcon name="refresh" /> Rollback
          </button>
          <ModalDialog v-model:open="rollback.open" title="Rollback status (Super Admin):">
            <form
              :id="`form-rollback-${item.id}`"
              class="mon-action-form"
              data-form="rollback"
              @submit.prevent="
                send('rollback', { keStatus: rollback.keStatus, alasan: rollback.alasan })
              "
            >
              <div class="cell-strong">{{ item.namaLengkap }}</div>
              <label class="sr-only" :for="`keStatus-${item.id}`">Status</label>
              <select
                :id="`keStatus-${item.id}`"
                v-model="rollback.keStatus"
                class="filter-select"
                required
              >
                <option v-for="{ value, label } in item.rollbackTo" :key="value" :value="value">
                  {{ label }}
                </option>
              </select>
              <label class="sr-only" :for="`alasan-${item.id}`">Alasan rollback (wajib)</label>
              <input
                :id="`alasan-${item.id}`"
                v-model="rollback.alasan"
                v-bind="aria('alasan')"
                type="text"
                maxlength="1000"
                class="vb-input"
                placeholder="Alasan rollback (wajib)"
                required
              />
              <div
                v-if="errors.alasan"
                :id="`alasan-${item.id}-error`"
                class="field-error"
                role="alert"
              >
                {{ errors.alasan[0] }}
              </div>
            </form>
            <template #footer>
              <button type="button" class="btn btn--secondary" @click="rollback.open = false">
                Batal
              </button>
              <button
                type="submit"
                :form="`form-rollback-${item.id}`"
                class="btn btn--danger"
                data-action="konfirmasi-rollback"
                :disabled="busy !== null"
                :aria-busy="busy === 'rollback'"
              >
                <AppIcon name="refresh" /> Rollback
              </button>
            </template>
          </ModalDialog>
        </template>
      </div>
    </div>
  </article>
</template>
