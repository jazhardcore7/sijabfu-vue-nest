<script setup lang="ts">
import EmptyState from '../components/EmptyState.vue';

defineProps<{ code: 403 | 404 }>();
</script>

<template>
  <EmptyState
    :icon="code === 403 ? 'shield' : 'search'"
    :title="code === 403 ? '403 - Akses ditolak' : '404 - Halaman tidak ditemukan'"
  >
    {{
      code === 403
        ? 'Akses ditolak: halaman ini tidak tersedia untuk role Anda.'
        : 'Alamat yang Anda buka tidak ada.'
    }}
    <template #action>
      <RouterLink :to="{ name: 'dashboard' }" class="btn btn--primary btn--sm">
        Kembali ke Beranda
      </RouterLink>
    </template>
  </EmptyState>
</template>
