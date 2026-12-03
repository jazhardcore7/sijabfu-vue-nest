<script setup lang="ts">
import AppAlert from './AppAlert.vue';

/** Loading and error state of a page (PRD 8). */
defineProps<{ error: string | null; loading: boolean }>();
defineEmits<{ retry: [] }>();
</script>

<template>
  <AppAlert v-if="error" type="error">
    <div>{{ error }}</div>
    <button
      type="button"
      class="btn btn--secondary btn--sm alert-action"
      data-action="retry"
      @click="$emit('retry')"
    >
      Coba lagi
    </button>
  </AppAlert>
  <p v-else-if="loading" class="dash-muted" role="status">Memuat data...</p>
</template>
