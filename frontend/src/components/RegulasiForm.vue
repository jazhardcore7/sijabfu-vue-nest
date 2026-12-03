<script setup lang="ts">
import { nextTick, reactive, ref, useTemplateRef } from 'vue';
import { ApiError, apiPost, apiPut } from '../api/http';
import type { RegulasiFormOptions, RegulasiItem } from '../api/regulasi';
import AppAlert from './AppAlert.vue';
import FormField from './FormField.vue';

/** Fields of one regulation: a new one, or `item` with an optional new file (FR-REG-2). */
const props = defineProps<{ id: string; options: RegulasiFormOptions; item?: RegulasiItem }>();
const busy = defineModel<boolean>('busy', { required: true });
const emit = defineEmits<{
  saved: [message: string];
  /** Someone else deleted the regulation. */
  gone: [message: string];
}>();

const values = reactive({
  judul: props.item?.judul ?? '',
  nomor: props.item?.nomor ?? '',
  // The current year for a new one
  tahun: props.item?.tahun ?? props.options.tahunMax - 1,
  kategori: props.item?.kategori ?? props.options.kategori[0],
});
const file = ref<File | null>(null);
const errors = ref<Record<string, string[]>>({});
const failure = ref<string | null>(null);
const form = useTemplateRef('form');
/** `busy` changes only with the next render, too late for a second submit in the same tick. */
let sending = false;

async function send() {
  if (busy.value || sending) return;
  busy.value = sending = true;
  errors.value = {};
  failure.value = null;
  const body = new FormData();
  for (const [field, value] of Object.entries(values)) body.set(field, String(value));
  if (file.value) body.set('file', file.value);
  try {
    const { message } = props.item
      ? await apiPut<{ message: string }>(`admin/regulasi/${props.item.id}`, body)
      : await apiPost<{ message: string }>('admin/regulasi', body);
    emit('saved', message);
  } catch (reason) {
    const message = reason instanceof Error ? reason.message : String(reason);
    if (reason instanceof ApiError && reason.status === 404) {
      emit('gone', message);
    } else if (reason instanceof ApiError && Object.keys(reason.errors).length > 0) {
      errors.value = reason.errors;
      await nextTick();
      form.value?.querySelector<HTMLElement>('[aria-invalid]')?.focus();
    } else {
      failure.value = message;
    }
  } finally {
    busy.value = sending = false;
  }
}
</script>

<template>
  <form
    :id="id"
    ref="form"
    :data-form="item ? 'edit-regulasi' : 'upload-regulasi'"
    @submit.prevent="send"
  >
    <div class="reg-form-grid" :class="{ 'card-body': !item }">
      <AppAlert v-if="failure" type="error" class="reg-full reg-failure">{{ failure }}</AppAlert>
      <FormField
        :id="`${id}-judul`"
        v-slot="{ aria }"
        class="reg-full"
        label="Judul / Tentang"
        required
        :error="errors.judul?.[0]"
      >
        <input
          :id="`${id}-judul`"
          v-model="values.judul"
          v-bind="aria"
          type="text"
          maxlength="300"
          required
        />
      </FormField>
      <FormField
        :id="`${id}-nomor`"
        v-slot="{ aria }"
        label="Nomor Peraturan"
        required
        :error="errors.nomor?.[0]"
      >
        <input
          :id="`${id}-nomor`"
          v-model="values.nomor"
          v-bind="aria"
          type="text"
          maxlength="200"
          placeholder="Contoh: Perka BPS No. 1 Tahun 2026"
          required
        />
      </FormField>
      <FormField
        :id="`${id}-tahun`"
        v-slot="{ aria }"
        label="Tahun"
        required
        :error="errors.tahun?.[0]"
      >
        <input
          :id="`${id}-tahun`"
          v-model="values.tahun"
          v-bind="aria"
          type="number"
          :min="options.tahunMin"
          :max="options.tahunMax"
          required
        />
      </FormField>
      <FormField
        :id="`${id}-kategori`"
        v-slot="{ aria }"
        label="Kategori"
        required
        :error="errors.kategori?.[0]"
      >
        <select :id="`${id}-kategori`" v-model="values.kategori" v-bind="aria" required>
          <option v-for="kategori in options.kategori" :key="kategori">{{ kategori }}</option>
        </select>
      </FormField>
      <FormField
        :id="`${id}-file`"
        v-slot="{ aria }"
        :label="item ? 'Ganti File PDF (opsional)' : 'File PDF'"
        :required="!item"
        :error="errors.file?.[0]"
      >
        <input
          :id="`${id}-file`"
          v-bind="aria"
          type="file"
          accept="application/pdf,.pdf"
          class="slot-file"
          :required="!item"
          @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null"
        />
      </FormField>
    </div>
    <slot />
  </form>
</template>

<style scoped>
.reg-failure {
  margin-bottom: var(--sp-4);
}
</style>
