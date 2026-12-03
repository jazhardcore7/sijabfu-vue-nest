<script setup lang="ts">
import type { StatusKey } from '../api/usulan';

/** Fixed colour per status, always with its label. */
defineProps<{ status: StatusKey | null; label: string }>();
</script>

<template>
  <span class="status-badge" :data-status="status ?? 'draf'">{{ label }}</span>
</template>
