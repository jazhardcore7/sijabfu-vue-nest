<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { StaffFilters } from '../api/staff';
import type { UserFilters } from '../api/users';
import AppIcon from './AppIcon.vue';

/** Search and the given filters of a list, kept in the address (FR-SATKER-14, FR-SATKER-18). */
const props = withDefaults(
  defineProps<{
    filters: Partial<StaffFilters & UserFilters & { tahun: { value: string; label: string }[] }>;
    /** Keeps the ids unique. */
    prefix: string;
    applyLabel: string;
    resetLabel: string;
    searchLabel?: string;
  }>(),
  { searchLabel: 'Cari NIP atau nama pegawai' },
);

const KEYS = ['q', 'tahun', 'status', 'role', 'satker', 'provinsi'] as const;
const keys = computed(() => KEYS.filter((key) => key === 'q' || props.filters[key]));

const route = useRoute();
const router = useRouter();
const values = reactive({ q: '', tahun: '', status: '', role: '', satker: '', provinsi: '' });
const active = computed(() => keys.value.some((key) => route.query[key]));

watch(
  () => route.query,
  (query) => {
    for (const key of KEYS) values[key] = String(query[key] ?? '');
  },
  { immediate: true },
);

/** Back to the first page. */
function apply() {
  const filled = keys.value.filter((key) => values[key].trim() !== '');
  void router.push({ query: Object.fromEntries(filled.map((key) => [key, values[key].trim()])) });
}
</script>

<template>
  <form class="filter-bar" role="search" @submit.prevent="apply">
    <div class="search-input-wrapper">
      <AppIcon name="search" class="search-icon" />
      <label :for="`${prefix}-q`" class="sr-only">{{ searchLabel }}</label>
      <input
        :id="`${prefix}-q`"
        v-model="values.q"
        type="search"
        class="search-input"
        :placeholder="`${searchLabel}...`"
      />
    </div>
    <template v-if="filters.tahun">
      <label :for="`${prefix}-tahun`" class="sr-only">Tahun</label>
      <select :id="`${prefix}-tahun`" v-model="values.tahun" class="filter-select">
        <option value="">-- Semua Tahun --</option>
        <option v-for="{ value, label } in filters.tahun" :key="value" :value="value">
          {{ label }}
        </option>
      </select>
    </template>
    <template v-if="filters.status">
      <label :for="`${prefix}-status`" class="sr-only">Status</label>
      <select :id="`${prefix}-status`" v-model="values.status" class="filter-select">
        <option value="">-- Semua Status --</option>
        <option v-for="{ value, label } in filters.status" :key="value" :value="value">
          {{ label }}
        </option>
      </select>
    </template>
    <template v-if="filters.role">
      <label :for="`${prefix}-role`" class="sr-only">Role</label>
      <select :id="`${prefix}-role`" v-model="values.role" class="filter-select">
        <option value="">-- Semua Role --</option>
        <option v-for="{ value, label } in filters.role" :key="value" :value="value">
          {{ label }}
        </option>
      </select>
    </template>
    <template v-if="filters.satker">
      <label :for="`${prefix}-satker`" class="sr-only">Satuan kerja</label>
      <select :id="`${prefix}-satker`" v-model="values.satker" class="filter-select">
        <option value="">-- Semua Satker --</option>
        <option v-for="{ value, label } in filters.satker" :key="value" :value="value">
          {{ label }}
        </option>
      </select>
    </template>
    <template v-if="filters.provinsi">
      <label :for="`${prefix}-provinsi`" class="sr-only">Provinsi</label>
      <select :id="`${prefix}-provinsi`" v-model="values.provinsi" class="filter-select">
        <option value="">-- Semua Provinsi --</option>
        <option v-for="{ value, label } in filters.provinsi" :key="value" :value="value">
          {{ label }}
        </option>
      </select>
    </template>
    <button type="submit" class="btn btn--primary">{{ applyLabel }}</button>
    <RouterLink v-if="active" :to="{ query: {} }" class="btn btn--secondary" data-action="reset">
      {{ resetLabel }}
    </RouterLink>
    <slot />
  </form>
</template>
