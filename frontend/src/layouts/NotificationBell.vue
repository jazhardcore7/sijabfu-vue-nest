<script setup lang="ts">
import AppIcon from '../components/AppIcon.vue';

// The list and the unread count arrive with FR-NOT-1 (phase 8); until then nobody has any
</script>

<template>
  <details class="nav-dropdown" data-layout="notification-bell">
    <summary class="notif-bell-btn" title="Notifikasi" aria-label="Notifikasi (0 belum dibaca)">
      <AppIcon name="bell" />
      <span class="notif-count" data-count="0">0</span>
    </summary>
    <div class="nav-dropdown-panel notif-panel">
      <div class="notif-panel-head"><span>Notifikasi</span></div>
      <div class="notif-empty">
        <AppIcon name="inbox" />
        <div>Belum ada notifikasi</div>
      </div>
    </div>
  </details>
</template>
