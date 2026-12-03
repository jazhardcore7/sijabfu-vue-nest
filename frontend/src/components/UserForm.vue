<script setup lang="ts">
import { reactive, ref } from 'vue';
import { apiPatch } from '../api/http';
import type { UserFilters, UserItem } from '../api/users';
import type { Flash } from '../stores/flash';
import AppIcon from './AppIcon.vue';

/** Role, satker and active flag of one user (FR-USR-1, FR-SATKER-3). The server checks the rules. */
const props = defineProps<{ user: UserItem; filters: UserFilters }>();
const emit = defineEmits<{ done: [Flash] }>();

const values = reactive({
  role: props.user.role,
  satkerTipe: props.user.satkerTipe ?? '',
  satkerKode: props.user.satkerKode ?? '',
  provinsiKode: props.user.provinsiKode ?? '',
  isActive: props.user.isActive,
});
const saving = ref(false);
/** The last option is a filter for empty ones, not a satker type. */
const satkerTypes = props.filters.satker.filter(({ value }) => value !== 'kosong');

async function save() {
  if (saving.value) return;
  saving.value = true;
  try {
    const { message } = await apiPatch<{ message: string }>(`admin/users/${props.user.id}`, values);
    emit('done', { type: 'success', message });
  } catch (reason) {
    const message = reason instanceof Error ? reason.message : String(reason);
    emit('done', { type: 'error', message: `${props.user.name}: ${message}` });
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <form class="user-form" data-form="ubah-user" novalidate @submit.prevent="save">
    <label class="sr-only" :for="`role-${user.id}`">Role {{ user.name }}</label>
    <select :id="`role-${user.id}`" v-model="values.role" class="filter-select">
      <option v-for="{ value, label } in filters.role" :key="value" :value="value">
        {{ label }}
      </option>
    </select>
    <label class="sr-only" :for="`satker-${user.id}`">Satuan kerja {{ user.name }}</label>
    <select :id="`satker-${user.id}`" v-model="values.satkerTipe" class="filter-select">
      <option value="">Satker belum diisi</option>
      <option v-for="{ value, label } in satkerTypes" :key="value" :value="value">
        {{ label }}
      </option>
    </select>
    <label class="sr-only" :for="`kode-${user.id}`">Kode satker {{ user.name }}</label>
    <input
      :id="`kode-${user.id}`"
      v-model="values.satkerKode"
      class="filter-select input-kode"
      inputmode="numeric"
      maxlength="4"
      placeholder="Kode"
    />
    <label class="sr-only" :for="`prov-${user.id}`">Provinsi {{ user.name }}</label>
    <select :id="`prov-${user.id}`" v-model="values.provinsiKode" class="filter-select">
      <option value="">Provinsi: -</option>
      <option v-for="{ value, label } in filters.provinsi" :key="value" :value="value">
        {{ label }}
      </option>
    </select>
    <label class="sr-only" :for="`aktif-${user.id}`">Status {{ user.name }}</label>
    <select :id="`aktif-${user.id}`" v-model="values.isActive" class="filter-select">
      <option :value="true">Aktif</option>
      <option :value="false">Nonaktif</option>
    </select>
    <button
      type="submit"
      class="btn btn--primary btn--sm"
      :aria-label="`Simpan ${user.name}`"
      :disabled="saving"
      :aria-busy="saving"
    >
      <AppIcon name="save" /> Simpan
    </button>
  </form>
</template>
