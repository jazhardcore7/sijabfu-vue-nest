<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import { ApiError, apiPost } from '../api/http';
import type { UsulanFormData, UsulanFormValues } from '../api/usulan';
import type { Flash } from '../stores/flash';
import AppAlert from './AppAlert.vue';
import AppIcon from './AppIcon.vue';
import FileActions from './FileActions.vue';
import FormField from './FormField.vue';
import StatusBadge from './StatusBadge.vue';

/** Data entry, uploads and sending of one proposal (FR-PU-1 to FR-PU-5). */
const props = defineProps<{
  data: UsulanFormData;
  /** Refreshes `data`; false when that failed. */
  reload: () => Promise<boolean>;
  urls: { store: string; resubmit: string; sync: string };
  identitySubtitle: string;
  trackerRoute: RouteLocationRaw;
  /** Shown above a proposal that someone else submitted. */
  readonlyNotice?: string;
  previousSelesai?: boolean;
  /** Pegawai of a new proposal by an Admin Satker: the first save creates it (FR-SATKER-8). */
  createFor?: number;
  /** Message from the previous page, until the next action. */
  initialNotice?: Flash | null;
}>();
const emit = defineEmits<{
  sent: [message: string];
  /** `createFor` is now a saved draft. `error` says why "Kirim" was refused after that. */
  created: [id: number, notice: { type: 'success' | 'error'; message: string }];
  /** The sync moved the pegawai out of the Admin's scope (FR-SATKER-10). */
  outOfScope: [message: string];
}>();

type Action = 'simpan' | 'kirim' | 'kirim-ulang' | 'sinkron';

const busy = ref<Action | null>(null);
const notice = ref<Flash | null>(props.initialNotice ?? null);
const errors = ref<Record<string, string[]>>({});
const alerts = ref<HTMLElement>();
const formElement = ref<HTMLFormElement>();

const values = reactive<UsulanFormValues>({
  nomorSurat: '',
  halSurat: '',
  satuanKerja: '',
  jabatanFungsional: '',
  jenisUsulan: '',
});
const files = reactive(new Map<string, File>());
/** A new key gives new, empty file inputs. */
const inputKey = ref(0);

const isPerbaikan = computed(() => props.data.usulan?.statusKey === 'perbaikan');
const errorMessages = computed(() => [...new Set(Object.values(errors.value).flat())]);
const changed = computed(() => {
  const saved = props.data.form;
  if (!saved) return false;
  const keys = Object.keys(values) as (keyof UsulanFormValues)[];
  return files.size > 0 || keys.some((key) => values[key] !== saved[key]);
});

function reset() {
  if (props.data.form) Object.assign(values, props.data.form);
  files.clear();
  inputKey.value += 1;
}
reset();

function chooseFile(key: string, event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (file) files.set(key, file);
  else files.delete(key);
}

/** One action at a time; its result gets the focus, so it is announced and in view. */
async function run(action: Action, work: () => Promise<void>) {
  if (busy.value) return;
  busy.value = action;
  notice.value = null;
  errors.value = {};
  try {
    await work();
  } catch (error) {
    if (error instanceof ApiError && Object.keys(error.errors).length > 0) {
      errors.value = error.errors;
    } else {
      const message = error instanceof Error ? error.message : String(error);
      notice.value = { type: 'error', message };
    }
  } finally {
    busy.value = null;
  }
  await nextTick();
  alerts.value?.focus();
}

async function refresh() {
  if (!(await props.reload())) return;
  await nextTick();
  reset();
}

/**
 * A refused "Kirim" has already saved the data and files, and a refusal because of the status means
 * that the page is out of date. Both need the state of the server. A validation error keeps the input.
 */
async function refreshWhenRefused<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    const refused = error instanceof ApiError && [403, 422].includes(error.status);
    if (refused && Object.keys(error.errors).length === 0) await refresh();
    throw error;
  }
}

interface Saved {
  id: number;
  message: string;
}

function formBody(aksi: 'simpan' | 'kirim'): FormData {
  const body = new FormData();
  body.set('aksi', aksi);
  for (const [key, value] of Object.entries(values)) body.set(key, value);
  return body;
}

function store(aksi: 'simpan' | 'kirim'): Promise<Saved> {
  const body = formBody(aksi);
  if (props.createFor) body.set('pegawaiId', String(props.createFor));
  for (const [key, file] of files) body.set(`berkas[${key}]`, file);
  return refreshWhenRefused(apiPost<Saved>(props.urls.store, body));
}

/**
 * Saves first and sends after that: a refused "Kirim" leaves a draft, and only the save tells its id.
 */
async function create(aksi: 'simpan' | 'kirim') {
  const { id, message } = await store('simpan');
  if (aksi === 'simpan') {
    emit('created', id, { type: 'success', message });
    return;
  }
  try {
    emit('sent', (await apiPost<Saved>(`${props.urls.store}/${id}`, formBody('kirim'))).message);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    emit('created', id, { type: 'error', message: reason });
  }
}

function submit(event: Event) {
  const button = (event as SubmitEvent).submitter as HTMLButtonElement | null;
  const aksi = button?.value === 'kirim' ? 'kirim' : 'simpan';
  return run(aksi, async () => {
    if (props.createFor) return create(aksi);
    const { message } = await store(aksi);
    if (aksi === 'kirim') {
      emit('sent', message);
      return;
    }
    await refresh();
    notice.value = { type: 'success', message };
  });
}

/** Unsaved changes are saved first, so they are not lost. */
async function resubmit() {
  if (changed.value && !formElement.value?.reportValidity()) return;
  await run('kirim-ulang', async () => {
    if (changed.value) {
      await store('simpan');
      await refresh();
    }
    const request = apiPost<{ message: string }>(props.urls.resubmit);
    emit('sent', (await refreshWhenRefused(request)).message);
  });
}

/** FR-PU-1: refreshes the identity and Satuan Kerja; other unsaved input stays. */
function sync() {
  return run('sinkron', async () => {
    const result = await apiPost<{
      ok: boolean;
      message: string;
      unitKerja: string | null;
      outOfScope?: boolean;
    }>(props.urls.sync);
    if (result.outOfScope) {
      emit('outOfScope', result.message);
      return;
    }
    if (result.ok) {
      await props.reload();
      if (result.unitKerja) values.satuanKerja = result.unitKerja;
    }
    notice.value = { type: result.ok ? 'success' : 'warning', message: result.message };
  });
}
</script>

<template>
  <div class="fu-wrapper">
    <div ref="alerts" tabindex="-1" class="fu-alerts">
      <AppAlert v-if="notice" :type="notice.type" :data-section="`notice-${notice.type}`">
        {{ notice.message }}
      </AppAlert>
      <AppAlert v-if="errorMessages.length > 0" type="error" data-section="validation-errors">
        <ul class="alert-list">
          <li v-for="message in errorMessages" :key="message">{{ message }}</li>
        </ul>
      </AppAlert>
    </div>

    <AppAlert
      v-if="previousSelesai"
      type="info"
      title="Usulan sebelumnya telah Selesai"
      data-section="usulan-selesai"
    >
      Anda dapat mengajukan usulan baru melalui formulir di bawah ini.
    </AppAlert>
    <AppAlert
      v-if="isPerbaikan"
      type="warning"
      title="Perbaikan: usulan Anda dinyatakan TMS"
      data-section="perbaikan-banner"
    >
      {{ data.usulan?.catatan || 'Perbaiki berkas yang ditandai, lalu klik "Kirim ulang".' }}
    </AppAlert>
    <AppAlert v-if="readonlyNotice" type="info" data-section="diajukan-admin">
      {{ readonlyNotice }}
    </AppAlert>

    <template v-if="!data.form">
      <div v-if="data.usulan" class="pb-hero" data-section="usulan-diproses">
        <div class="pb-hero-top">
          <div>
            <div class="pb-hero-label">Usulan Sedang Diproses</div>
            <div class="pb-hero-name">{{ data.usulan.namaLengkap }}</div>
            <div class="pb-hero-meta">
              <span class="pb-hero-chip">
                <AppIcon name="user" /> {{ data.usulan.jabatanFungsional }}
              </span>
              <span class="pb-hero-chip">
                <AppIcon name="file-text" /> {{ data.usulan.jenisUsulan }}
              </span>
            </div>
          </div>
          <StatusBadge :status="data.usulan.statusKey" :label="data.usulan.statusLabel" />
        </div>
        <p class="pb-hero-note">
          Data dan berkas tidak dapat diubah selama usulan diproses. Pantau perkembangannya di menu
          <RouterLink :to="trackerRoute">Pelacakan Status</RouterLink>.
        </p>
      </div>

      <div v-if="data.berkas" class="card" data-section="berkas-readonly">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="file-text" /> Berkas Persyaratan</h2>
        </div>
        <div class="card-body">
          <ul class="slot-list">
            <li v-for="slot in data.berkas" :key="slot.key" class="slot-item">
              <div class="slot-main">
                <div class="slot-title">{{ slot.label }}</div>
                <div v-if="slot.file" class="slot-status ok">
                  <AppIcon name="check-circle" /> {{ slot.file.originalName }}
                </div>
                <div v-else class="slot-status"><AppIcon name="clock" /> Belum diunggah</div>
              </div>
              <div v-if="slot.file" class="slot-actions">
                <FileActions :id="slot.file.id" type="berkas" :label="slot.label" />
              </div>
            </li>
          </ul>
        </div>
      </div>
    </template>

    <template v-else>
      <form class="card fu-sync" data-form="sinkron-simpeg" @submit.prevent="sync">
        <div class="card-header">
          <div>
            <h2 class="card-title"><AppIcon name="refresh" /> Sinkron Data dengan SIMPEG/SIASN</h2>
            <div class="card-subtitle">
              Perbarui nama, jabatan, dan unit kerja dari SIMPEG/SIASN
            </div>
          </div>
          <button
            type="submit"
            class="btn btn--secondary"
            data-action="sinkron-simpeg"
            :disabled="busy !== null"
            :aria-busy="busy === 'sinkron'"
          >
            <AppIcon name="refresh" /> Sinkron Data
          </button>
        </div>
      </form>

      <form id="formPengajuan" ref="formElement" @submit.prevent="submit">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><AppIcon name="user" /> Entri Data</h2>
              <div class="card-subtitle">{{ identitySubtitle }}</div>
            </div>
          </div>
          <div class="card-body">
            <div class="fu-identity">
              <FormField id="fu-nama" label="Nama Lengkap">
                <input id="fu-nama" type="text" :value="data.identity.name" readonly />
              </FormField>
              <FormField id="fu-nip" label="NIP">
                <input id="fu-nip" type="text" :value="data.identity.nip" readonly />
              </FormField>
              <FormField id="fu-email" label="Email">
                <input id="fu-email" type="text" :value="data.identity.email" readonly />
              </FormField>
              <FormField id="fu-jabatan" label="Jabatan">
                <input id="fu-jabatan" type="text" :value="data.identity.jabatan" readonly />
              </FormField>
            </div>

            <div class="fu-grid">
              <FormField
                id="nomorSurat"
                v-slot="{ aria }"
                label="Nomor Surat"
                required
                :error="errors.nomorSurat?.[0]"
              >
                <input
                  id="nomorSurat"
                  v-model="values.nomorSurat"
                  v-bind="aria"
                  type="text"
                  maxlength="200"
                  placeholder="Contoh: 001/BPS-RI/SDM/X/2026"
                  required
                />
              </FormField>
              <FormField
                id="halSurat"
                v-slot="{ aria }"
                label="Hal Surat"
                required
                :error="errors.halSurat?.[0]"
              >
                <input
                  id="halSurat"
                  v-model="values.halSurat"
                  v-bind="aria"
                  type="text"
                  maxlength="300"
                  placeholder="Contoh: Permohonan Uji Kompetensi Kenaikan Jenjang"
                  required
                />
              </FormField>
              <FormField
                id="satuanKerja"
                v-slot="{ aria }"
                class="fu-grid-full"
                label="Satuan Kerja"
                required
                :error="errors.satuanKerja?.[0]"
              >
                <input
                  id="satuanKerja"
                  v-model="values.satuanKerja"
                  v-bind="aria"
                  type="text"
                  maxlength="200"
                  placeholder="Contoh: BPS Provinsi DKI Jakarta"
                  required
                />
              </FormField>
              <FormField
                id="jabatanFungsional"
                v-slot="{ aria }"
                label="Jabatan Fungsional"
                required
                :error="errors.jabatanFungsional?.[0]"
              >
                <select
                  id="jabatanFungsional"
                  v-model="values.jabatanFungsional"
                  v-bind="aria"
                  required
                >
                  <option value="" disabled>-- Pilih Jabatan Fungsional --</option>
                  <option v-for="item in data.jabatanFungsionalList" :key="item" :value="item">
                    {{ item }}
                  </option>
                </select>
              </FormField>
              <FormField
                id="jenisUsulan"
                v-slot="{ aria }"
                label="Jenis Usulan"
                required
                :error="errors.jenisUsulan?.[0]"
              >
                <select id="jenisUsulan" v-model="values.jenisUsulan" v-bind="aria" required>
                  <option value="" disabled>-- Pilih Jenis Usulan --</option>
                  <option v-for="item in data.jenisUsulanList" :key="item" :value="item">
                    {{ item }}
                  </option>
                </select>
              </FormField>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><AppIcon name="upload" /> Upload Berkas Persyaratan</h2>
              <div class="card-subtitle">
                Format PDF, maksimal {{ data.maxMb }} MB per berkas. Berkas dapat diunggah bertahap
                lalu disimpan.
              </div>
            </div>
          </div>
          <div class="card-body">
            <ul class="slot-list">
              <li
                v-for="(slot, i) in data.berkas"
                :key="slot.key"
                class="slot-item"
                :class="{
                  'is-flagged': slot.file?.perluPerbaikan,
                  'has-error': errors[`berkas.${slot.key}`],
                }"
                :data-slot="slot.key"
              >
                <div class="slot-main">
                  <label class="slot-title" :for="`berkas-${slot.key}`">
                    {{ i + 1 }}. {{ slot.label }}
                    <span class="field-required" aria-hidden="true">*</span>
                  </label>
                  <div v-if="slot.file" class="slot-status ok">
                    <AppIcon name="check-circle" /> {{ slot.file.originalName }}
                  </div>
                  <div v-else class="slot-status"><AppIcon name="clock" /> Belum diunggah</div>
                  <div v-if="slot.file?.perluPerbaikan" class="slot-flag-note">
                    <AppIcon name="alert-triangle" />
                    Perlu perbaikan{{ slot.file.catatan ? `: ${slot.file.catatan}` : '' }}
                  </div>
                  <div
                    v-if="errors[`berkas.${slot.key}`]"
                    :id="`berkas-${slot.key}-error`"
                    class="field-error"
                  >
                    {{ errors[`berkas.${slot.key}`]?.[0] }}
                  </div>
                </div>
                <div v-if="slot.file" class="slot-actions">
                  <FileActions :id="slot.file.id" type="berkas" :label="slot.label" />
                </div>
                <input
                  :id="`berkas-${slot.key}`"
                  :key="inputKey"
                  type="file"
                  accept="application/pdf,.pdf"
                  class="slot-file"
                  :aria-invalid="errors[`berkas.${slot.key}`] ? true : undefined"
                  :aria-describedby="
                    errors[`berkas.${slot.key}`] ? `berkas-${slot.key}-error` : undefined
                  "
                  @change="chooseFile(slot.key, $event)"
                />
              </li>
            </ul>
          </div>
          <div class="card-footer fu-submit-row">
            <button
              type="submit"
              value="simpan"
              class="btn btn--secondary"
              data-action="simpan"
              :disabled="busy !== null"
              :aria-busy="busy === 'simpan'"
            >
              <AppIcon name="save" /> Simpan
            </button>
            <button
              v-if="!isPerbaikan"
              type="submit"
              value="kirim"
              class="btn btn--primary"
              data-action="kirim-usulan"
              :disabled="busy !== null"
              :aria-busy="busy === 'kirim'"
            >
              <AppIcon name="send" /> Kirim Usulan
            </button>
          </div>
        </div>
      </form>

      <form v-if="isPerbaikan" class="fu-resend" @submit.prevent="resubmit">
        <button
          type="submit"
          class="btn btn--primary"
          data-action="kirim-ulang"
          :disabled="busy !== null"
          :aria-busy="busy === 'kirim-ulang'"
        >
          <AppIcon name="send" /> Kirim Ulang
        </button>
      </form>
    </template>
  </div>
</template>

<style scoped>
/* Stays below the sticky navbar when the result gets the focus */
.fu-alerts {
  scroll-margin-top: 96px;
}
</style>
