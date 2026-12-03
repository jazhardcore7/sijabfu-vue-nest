<script setup lang="ts">
import { nextTick, reactive, ref, useTemplateRef } from 'vue';
import { useRouter } from 'vue-router';
import { ApiError, apiDelete } from '../api/http';
import type { AdminRegulasiData, RegulasiItem } from '../api/regulasi';
import { useListPath, usePageData } from '../api/usePageData';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import FileActions from '../components/FileActions.vue';
import ListFilterBar from '../components/ListFilterBar.vue';
import ModalDialog from '../components/ModalDialog.vue';
import PageState from '../components/PageState.vue';
import PaginationNav from '../components/PaginationNav.vue';
import RegulasiForm from '../components/RegulasiForm.vue';
import { useFlashStore, type Flash } from '../stores/flash';

/** Upload, edit and delete regulations (FR-REG-2). */
const router = useRouter();
const { data, error, load } = usePageData<AdminRegulasiData>(useListPath('admin/regulasi'));

const notice = ref<Flash | null>(useFlashStore().take());
const alerts = useTemplateRef('alerts');
const busy = ref(false);
/** A new key empties the upload form. */
const uploads = ref(0);
const dialog = reactive({ edit: false, remove: false });
const selected = ref<RegulasiItem | null>(null);
/** Counts the openings, so the edit form always starts with the stored values. */
const openings = ref(0);

async function open(name: 'edit' | 'remove', item: RegulasiItem) {
  selected.value = item;
  openings.value += 1;
  // The content first: the dialog puts the focus on its first control
  await nextTick();
  dialog[name] = true;
}

/** The result gets the focus, so it is announced and in view; the row may have left the list. */
async function done(type: Flash['type'], message: string) {
  dialog.edit = false;
  dialog.remove = false;
  await load();
  notice.value = { type, message };
  await nextTick();
  alerts.value?.focus();
}

async function uploaded(message: string) {
  uploads.value += 1;
  await router.push({ query: {} });
  await done('success', message);
}

/** Esc must not hide the answer to a running request. */
function keepWhileBusy(event: Event) {
  if (busy.value) event.preventDefault();
}

async function remove() {
  if (busy.value || !selected.value) return;
  busy.value = true;
  try {
    const url = `admin/regulasi/${selected.value.id}`;
    const { message } = await apiDelete<{ message: string }>(url);
    await done('success', message);
  } catch (reason) {
    await done('error', reason instanceof ApiError ? reason.message : String(reason));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="book" /> Regulasi</h1>
      <p class="page-header-desc">
        Daftar peraturan, upload peraturan, hapus peraturan, edit peraturan, dan preview peraturan
      </p>
    </div>

    <div ref="alerts" tabindex="-1" class="reg-alerts">
      <AppAlert v-if="notice" :type="notice.type" :data-section="`notice-${notice.type}`">
        {{ notice.message }}
      </AppAlert>
      <PageState :error="error" :loading="!data" @retry="load" />
    </div>

    <div v-if="data" class="stack">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="upload" /> Upload Peraturan</h2>
          <span class="card-subtitle">PDF, maksimal {{ data.form.maxMb }} MB</span>
        </div>
        <RegulasiForm
          id="reg-baru"
          :key="uploads"
          v-model:busy="busy"
          :options="data.form"
          @saved="uploaded"
        >
          <div class="card-footer form-actions">
            <button type="submit" class="btn btn--primary" :disabled="busy" :aria-busy="busy">
              <AppIcon name="upload" /> Upload
            </button>
          </div>
        </RegulasiForm>
      </div>

      <div class="card card--flush">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="book" /> Daftar Peraturan</h2>
          <span v-if="!error" class="group-count" role="status">
            {{ data.meta.total }} peraturan
          </span>
        </div>

        <ListFilterBar
          :filters="{}"
          prefix="reg"
          search-label="Cari judul atau nomor peraturan"
          apply-label="Cari"
          reset-label="Reset"
        />

        <template v-if="!error">
          <EmptyState v-if="data.data.length === 0" title="Belum ada peraturan." />
          <div v-else class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Nomor &amp; Judul</th>
                  <th>Kategori</th>
                  <th>Tahun</th>
                  <th>File</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in data.data" :key="item.id" :data-regulasi="item.id">
                  <td class="reg-tentang">
                    <div class="cell-strong">{{ item.nomor }}</div>
                    <div class="cell-sub">{{ item.judul }}</div>
                  </td>
                  <td>{{ item.kategori }}</td>
                  <td>
                    <span class="tahun-badge">{{ item.tahun }}</span>
                  </td>
                  <td>
                    <div v-if="item.hasFile" class="btn-group-reg">
                      <FileActions :id="item.id" type="regulasi" :label="item.nomor" />
                    </div>
                    <span v-else class="badge-muted" data-section="file-belum-tersedia">
                      File belum tersedia
                    </span>
                  </td>
                  <td>
                    <div class="cell-actions">
                      <button
                        type="button"
                        class="btn btn--secondary btn--sm"
                        data-action="edit-regulasi"
                        :aria-label="`Edit ${item.nomor}`"
                        :disabled="busy"
                        @click="open('edit', item)"
                      >
                        <AppIcon name="pencil" /> Edit
                      </button>
                      <button
                        type="button"
                        class="btn btn--danger btn--sm"
                        data-action="hapus-regulasi"
                        :aria-label="`Hapus ${item.nomor}`"
                        :disabled="busy"
                        @click="open('remove', item)"
                      >
                        <AppIcon name="trash" /> Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <PaginationNav class="card-footer" :meta="data.meta" noun="peraturan" />
        </template>
      </div>
    </div>

    <ModalDialog
      v-model:open="dialog.edit"
      title="Edit"
      class="modal--wide"
      @cancel="keepWhileBusy"
    >
      <RegulasiForm
        v-if="data && selected"
        id="reg-edit"
        :key="openings"
        v-model:busy="busy"
        :options="data.form"
        :item="selected"
        @saved="done('success', $event)"
        @gone="done('error', $event)"
      />
      <template #footer>
        <button
          type="button"
          class="btn btn--secondary"
          :disabled="busy"
          @click="dialog.edit = false"
        >
          Batal
        </button>
        <button
          type="submit"
          form="reg-edit"
          class="btn btn--primary"
          :disabled="busy"
          :aria-busy="busy"
        >
          <AppIcon name="save" /> Simpan Perubahan
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      v-model:open="dialog.remove"
      :title="`Hapus peraturan ${selected?.nomor ?? ''}?`"
      @cancel="keepWhileBusy"
    >
      {{ selected?.judul }}
      <template #footer>
        <button
          type="button"
          class="btn btn--secondary"
          :disabled="busy"
          @click="dialog.remove = false"
        >
          Batal
        </button>
        <button
          type="button"
          class="btn btn--danger"
          data-action="konfirmasi-hapus"
          :disabled="busy"
          :aria-busy="busy"
          @click="remove"
        >
          <AppIcon name="trash" /> Hapus
        </button>
      </template>
    </ModalDialog>
  </div>
</template>

<style scoped>
/* Stays below the sticky navbar when the result gets the focus */
.reg-alerts {
  scroll-margin-top: 96px;
}
.reg-alerts > * {
  margin-bottom: var(--sp-4);
}
</style>
