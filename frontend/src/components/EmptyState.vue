<script setup lang="ts">
import AppIcon from './AppIcon.vue';
import type { IconName } from './icons';

withDefaults(defineProps<{ title: string; icon?: IconName }>(), { icon: 'inbox' });
</script>

<template>
  <div class="empty-state">
    <div class="empty-state-icon"><AppIcon :name="icon" /></div>
    <div class="empty-state-title">{{ title }}</div>
    <div v-if="$slots.default" class="empty-state-text"><slot /></div>
    <slot name="action" />
  </div>
</template>
