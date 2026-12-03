<script setup lang="ts">
import { computed } from 'vue';
import type { ChartBar } from '../api/dashboard';

/** Horizontal bars in plain CSS. Each bar has its number as text, so colour is never the only cue. */
const props = defineProps<{
  chartId: string;
  title: string;
  bars: ChartBar[];
  /** Default: the fixed colour of each status. */
  color?: string;
}>();

const total = computed(() => props.bars.reduce((sum, { value }) => sum + value, 0));
const max = computed(() => Math.max(1, ...props.bars.map(({ value }) => value)));

function style({ key, value }: ChartBar) {
  return {
    width: `${Math.round((value / max.value) * 1000) / 10}%`,
    background: props.color ?? `var(--s-${key}-bar)`,
  };
}
</script>

<template>
  <figure class="dash-chart" :data-chart="chartId" :aria-label="title">
    <div class="dash-chart-head">
      <span class="dash-chart-title">{{ title }}</span>
      <span class="dash-chart-total">Total: {{ total }}</span>
    </div>
    <ul class="dash-chart-body">
      <li v-for="bar in bars" :key="bar.label" class="dash-bar-row" :data-bar="bar.key">
        <div class="dash-bar-label" :title="bar.label">{{ bar.label }}</div>
        <div class="dash-bar-track" aria-hidden="true">
          <div class="dash-bar-fill" :style="style(bar)"></div>
        </div>
        <div class="dash-bar-value">{{ bar.value }}</div>
      </li>
    </ul>
  </figure>
</template>

<style scoped>
.dash-chart {
  margin: 0;
}
.dash-chart-body {
  list-style: none;
  margin: 0;
  padding: 0;
}
/* Two jenis usulan differ only at the end, so labels wrap instead of being cut */
.dash-bar-label {
  white-space: normal;
}
</style>
