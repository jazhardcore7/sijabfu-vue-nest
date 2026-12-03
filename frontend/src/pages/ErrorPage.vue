<script setup lang="ts">
import EmptyState from '../components/EmptyState.vue';
import { useFlashStore } from '../stores/flash';

const props = defineProps<{ code: 403 | 404 }>();
/** The reason of the refused page, when there is a specific one (FR-SATKER-6). */
const reason = props.code === 403 ? useFlashStore().takeError() : null;
</script>

<template>
  <EmptyState
    :icon="code === 403 ? 'shield' : 'search'"
    :title="code === 403 ? '403 - Akses ditolak' : '404 - Halaman tidak ditemukan'"
  >
    {{
      code === 403
        ? (reason ?? 'Akses ditolak: halaman ini tidak tersedia untuk role Anda.')
        : 'Alamat yang Anda buka tidak ada.'
    }}
    <template #action>
      <RouterLink :to="{ name: 'dashboard' }" class="btn btn--primary btn--sm">
        Kembali ke Beranda
      </RouterLink>
    </template>
  </EmptyState>
</template>
