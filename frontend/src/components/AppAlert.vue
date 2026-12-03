<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from './AppIcon.vue';
import type { IconName } from './icons';

const props = withDefaults(
  defineProps<{ type?: 'success' | 'error' | 'warning' | 'info'; title?: string }>(),
  { type: 'info', title: undefined },
);

const icons: Record<typeof props.type, IconName> = {
  success: 'check-circle',
  error: 'alert-circle',
  warning: 'alert-triangle',
  info: 'info',
};
const role = computed(() => (['error', 'warning'].includes(props.type) ? 'alert' : 'status'));
</script>

<template>
  <div class="alert" :class="`alert--${type}`" :role="role">
    <AppIcon :name="icons[type]" />
    <div>
      <div v-if="title" class="alert-title">{{ title }}</div>
      <slot />
    </div>
  </div>
</template>
