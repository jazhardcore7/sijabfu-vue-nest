<script setup lang="ts">
/** Progress per satker: selesai of total, with a bar (Tim JF and Admin Provinsi). */
defineProps<{
  title: string;
  meta: string;
  rows: { satker: string; selesai: number; total: number; persen: number }[];
}>();

const angka = new Intl.NumberFormat('id-ID');
</script>

<template>
  <article class="dash-card tj-card" data-section="tracking">
    <div class="tj-card-head">
      <h2 class="tj-card-title">{{ title }}</h2>
      <p class="tj-muted" data-value="tracking-meta">{{ meta }}</p>
    </div>
    <ul v-if="rows.length" class="tj-track">
      <li v-for="row in rows" :key="row.satker">
        <div class="tj-track-top">
          <span class="tj-track-name">{{ row.satker }}</span>
          <span class="tj-muted tj-nowrap">
            {{ angka.format(row.selesai) }} dari {{ angka.format(row.total) }} · {{ row.persen }}%
          </span>
        </div>
        <div
          class="tj-progress"
          role="progressbar"
          :aria-valuenow="row.persen"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="`Progress ${row.satker}`"
        >
          <span :style="{ width: `${row.persen}%` }"></span>
        </div>
      </li>
    </ul>
    <p v-else class="tj-muted">Belum ada usulan.</p>
  </article>
</template>

<style scoped>
.tj-track {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  margin: 0;
  padding: 0;
  list-style: none;
}
.tj-track-top {
  display: flex;
  justify-content: space-between;
  gap: var(--sp-3);
  margin-bottom: var(--sp-2);
}
.tj-track-name {
  min-width: 0;
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--c-text);
  overflow-wrap: anywhere;
}
.tj-progress {
  height: 8px;
  overflow: hidden;
  border-radius: var(--r-pill);
  background: var(--c-surface-3);
}
.tj-progress span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--c-primary);
}
</style>
