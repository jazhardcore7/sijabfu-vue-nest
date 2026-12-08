<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router';
import AppIcon from './AppIcon.vue';

/** JF filter of the Tim JF and Admin Provinsi dashboards: kept in `?jf=` and sent to the server. */
defineProps<{ jf: string | null; options: readonly string[]; note: string }>();

const route = useRoute();
const router = useRouter();

function pilihJf(event: Event) {
  const jf = (event.target as HTMLSelectElement).value;
  const query = { ...route.query };
  delete query.jf;
  void router.push({ query: jf ? { ...query, jf } : query });
}
</script>

<template>
  <div class="tj-filter-block" data-section="filter-jf">
    <div class="dash-card tj-filter">
      <label for="tj-jf" class="tj-filter-label">Jabatan Fungsional</label>
      <div class="tj-select">
        <AppIcon name="search" class="tj-select-icon" />
        <select id="tj-jf" class="filter-select" :value="jf ?? ''" @change="pilihJf">
          <option value="">Semua JF</option>
          <option v-for="option in options" :key="option" :value="option">{{ option }}</option>
        </select>
      </div>
      <RouterLink
        :to="{ query: {} }"
        class="tj-link tj-reset"
        data-action="reset-filter"
        :aria-disabled="jf === null"
        >Reset Filter</RouterLink
      >
    </div>
    <p class="tj-note" data-value="filter-note">{{ note }}</p>
  </div>
</template>

<style scoped>
.tj-filter-block {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}
.tj-filter {
  display: flex;
  align-items: center;
  gap: var(--sp-3) var(--sp-4);
  flex-wrap: wrap;
  padding: var(--sp-3) var(--sp-5);
}
.tj-filter-label {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--c-text-2);
}
.tj-select {
  position: relative;
  flex: 0 1 360px;
  min-width: 0;
}
.tj-select-icon {
  position: absolute;
  top: 50%;
  left: var(--sp-3);
  width: 16px;
  height: 16px;
  transform: translateY(-50%);
  color: var(--c-text-faint);
  pointer-events: none;
}
.tj-select .filter-select {
  width: 100%;
  padding-left: 36px;
  background-color: var(--c-surface-2);
}
.tj-reset {
  margin-left: auto;
}
.tj-note {
  font-size: var(--fs-xs);
  color: var(--c-text-muted);
}
@media (max-width: 640px) {
  .tj-filter {
    padding: var(--sp-4);
  }
  .tj-select {
    flex-basis: 100%;
  }
  .tj-reset {
    margin-left: 0;
  }
}
</style>
