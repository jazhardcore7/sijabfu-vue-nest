<script setup lang="ts">
import type { MonitoringItem } from '../api/staff';
import AppIcon from './AppIcon.vue';

/** Small tracker. Each stage has its label and state as text, not only a colour. */
defineProps<{ steps: MonitoringItem['stages'] }>();

const STATE_LABELS = {
  done: 'Selesai',
  active: 'Sedang Diproses',
  perbaikan: 'Perbaikan',
  pending: 'Belum Mulai',
};
</script>

<template>
  <ol class="tracker" :style="{ '--tracker-steps': steps.length }">
    <li
      v-for="(step, i) in steps"
      :key="step.key"
      class="tracker-step"
      :data-stage="step.key"
      :data-state="step.state"
    >
      <span class="tracker-dot">
        <AppIcon v-if="step.state === 'done'" name="check" />
        <template v-else>{{ i + 1 }}</template>
      </span>
      <span>
        {{ step.label }} <span class="tracker-state">· {{ STATE_LABELS[step.state] }}</span>
      </span>
    </li>
  </ol>
</template>
