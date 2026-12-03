<script setup lang="ts">
import type { NotificationItem } from '../stores/notifications';
import AppIcon from './AppIcon.vue';
import NotificationLink from './NotificationLink.vue';

/** Dashboard card of pegawai and Admin Satker. */
defineProps<{ items: NotificationItem[] }>();
</script>

<template>
  <div class="dash-card" data-section="notifikasi-terbaru">
    <h2 class="dash-card-title"><AppIcon name="bell" /> Notifikasi Terbaru</h2>
    <div v-for="item in items" :key="item.id" class="dash-notif-item">
      <NotificationLink :item="item">{{ item.judul }}</NotificationLink>
      <div class="dash-muted">{{ item.pesan }}</div>
    </div>
    <div v-if="items.length === 0" class="dash-muted">Belum ada notifikasi.</div>
  </div>
</template>

<style scoped>
.dash-notif-item {
  overflow-wrap: anywhere;
}
</style>
