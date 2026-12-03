<script setup lang="ts">
import AppAlert from '../components/AppAlert.vue';
import EmptyState from '../components/EmptyState.vue';
import { useFlashStore } from '../stores/flash';

/** Temporary: each phase replaces the pages it builds. */
const notice = useFlashStore().take();
</script>

<template>
  <div class="stack">
    <AppAlert v-if="notice" :type="notice.type">{{ notice.message }}</AppAlert>
    <EmptyState title="Halaman ini belum tersedia." />
  </div>
</template>
