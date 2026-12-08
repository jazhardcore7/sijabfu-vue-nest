<script setup lang="ts">
import { computed } from 'vue';
import type { ChartBar } from '../api/dashboard';

/** Share of proposals selesai and the flow per status (Tim JF and Admin Provinsi). */
const props = defineProps<{
  ringkasan: { total: number; selesai: number; persenSelesai: number; perStatus: ChartBar[] };
}>();

const angka = new Intl.NumberFormat('id-ID');
const R = 52;
const KELILING = 2 * Math.PI * R;
const donutDash = computed(() => `${(props.ringkasan.persenSelesai / 100) * KELILING} ${KELILING}`);

/** Segments of the stacked bar; empty statuses take no room. */
const segmen = computed(() =>
  props.ringkasan.perStatus.map((bar) => ({
    ...bar,
    lebar: props.ringkasan.total === 0 ? 0 : (bar.value / props.ringkasan.total) * 100,
  })),
);
</script>

<template>
  <article class="dash-card tj-card tj-ringkasan" data-section="ringkasan">
    <div class="tj-donut-wrap">
      <svg
        class="tj-donut"
        viewBox="0 0 128 128"
        role="img"
        :aria-label="`${ringkasan.persenSelesai}% usulan selesai`"
      >
        <circle class="tj-donut-track" cx="64" cy="64" :r="R" />
        <circle
          class="tj-donut-value"
          cx="64"
          cy="64"
          :r="R"
          :stroke-dasharray="donutDash"
          transform="rotate(-90 64 64)"
        />
        <text x="64" y="72" text-anchor="middle" class="tj-donut-text">
          {{ ringkasan.persenSelesai }}%
        </text>
      </svg>
      <div>
        <p class="tj-label">Usulan selesai</p>
        <p class="tj-big" data-value="selesai">{{ angka.format(ringkasan.selesai) }}</p>
        <p class="tj-muted">
          {{ angka.format(ringkasan.selesai) }} dari {{ angka.format(ringkasan.total) }} usulan
        </p>
      </div>
    </div>

    <div class="tj-alur" data-section="alur-usulan">
      <div class="tj-card-head">
        <h2 class="tj-card-title">Alur Usulan</h2>
        <p class="tj-muted" data-value="total">Total: {{ angka.format(ringkasan.total) }} usulan</p>
      </div>
      <div
        class="tj-stack"
        role="img"
        :aria-label="segmen.map((s) => `${s.label} ${s.value}`).join(', ')"
      >
        <span
          v-for="s in segmen"
          v-show="s.value > 0"
          :key="s.key"
          class="tj-stack-seg"
          :style="{ width: `${s.lebar}%`, background: `var(--s-${s.key}-bar)` }"
          :title="`${s.label}: ${s.value}`"
        ></span>
      </div>
      <ul class="tj-legend">
        <li v-for="s in segmen" :key="s.key" :data-status="s.key">
          <span class="tj-dot" :style="{ background: `var(--s-${s.key}-bar)` }"></span>
          <span class="tj-legend-label">{{ s.label }}</span>
          <strong>{{ angka.format(s.value) }}</strong>
        </li>
      </ul>
    </div>
  </article>
</template>

<style scoped>
.tj-ringkasan {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--sp-6);
  align-items: center;
}
.tj-donut-wrap {
  display: flex;
  align-items: center;
  gap: var(--sp-5);
  padding-right: var(--sp-6);
  border-right: 1px solid var(--c-border);
}
.tj-donut {
  width: 112px;
  height: 112px;
  flex-shrink: 0;
}
.tj-donut circle {
  fill: none;
  stroke-width: 12;
}
.tj-donut-track {
  stroke: var(--c-surface-3);
}
.tj-donut-value {
  stroke: var(--c-primary);
  stroke-linecap: round;
}
.tj-donut-text {
  font-size: 24px;
  font-weight: var(--fw-semibold);
  fill: var(--c-text);
}
.tj-label {
  font-size: var(--fs-sm);
  color: var(--c-text-muted);
}
.tj-big {
  font-size: 40px;
  font-weight: var(--fw-bold);
  line-height: 1.1;
  color: var(--c-text);
  font-variant-numeric: tabular-nums;
}
.tj-alur {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  min-width: 0;
}
.tj-stack {
  display: flex;
  height: 14px;
  overflow: hidden;
  border-radius: var(--r-pill);
  background: var(--c-surface-3);
}
.tj-legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2) var(--sp-6);
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--fs-sm);
  color: var(--c-text-2);
}
.tj-legend li {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
}
.tj-legend strong {
  color: var(--c-text);
  font-variant-numeric: tabular-nums;
}
.tj-dot {
  width: 10px;
  height: 10px;
  flex-shrink: 0;
  border-radius: 50%;
}
@media (max-width: 760px) {
  .tj-ringkasan {
    grid-template-columns: minmax(0, 1fr);
  }
  .tj-donut-wrap {
    padding: 0 0 var(--sp-5);
    border-right: none;
    border-bottom: 1px solid var(--c-border);
  }
}
</style>
