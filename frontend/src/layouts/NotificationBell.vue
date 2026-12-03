<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import AppIcon from '../components/AppIcon.vue';
import NotificationLink from '../components/NotificationLink.vue';
import { useNotificationsStore } from '../stores/notifications';
import { formatDateTime } from './datetime';

/** FR-NOT-1: unread count, 10 latest, mark all read. */
const store = useNotificationsStore();
const details = useTemplateRef('details');
const error = ref<string | null>(null);
const marking = ref(false);

function onToggle() {
  error.value = null;
  if (details.value?.open) void store.refresh();
}

function close() {
  if (details.value) details.value.open = false;
}

async function readAll() {
  if (marking.value) return;
  marking.value = true;
  error.value = null;
  try {
    await store.readAll();
    // The button is gone now
    details.value?.querySelector('summary')?.focus();
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : String(reason);
  } finally {
    marking.value = false;
  }
}
</script>

<template>
  <details ref="details" class="nav-dropdown" data-layout="notification-bell" @toggle="onToggle">
    <summary
      class="notif-bell-btn"
      title="Notifikasi"
      :aria-label="`Notifikasi (${store.unread} belum dibaca)`"
    >
      <AppIcon name="bell" />
      <span class="notif-count" :data-count="store.unread">
        {{ store.unread > 99 ? '99+' : store.unread }}
      </span>
    </summary>
    <div class="nav-dropdown-panel notif-panel">
      <div class="notif-panel-head">
        <span>Notifikasi</span>
        <button
          v-if="store.unread > 0"
          type="button"
          class="notif-read-all"
          data-action="baca-semua"
          :disabled="marking"
          @click="readAll"
        >
          Tandai semua dibaca
        </button>
      </div>
      <p v-if="error" class="notif-error" role="alert">{{ error }}</p>
      <NotificationLink
        v-for="item in store.items"
        :key="item.id"
        :item="item"
        class="notif-item"
        :class="{ 'is-unread': !item.read }"
        @opened="close"
      >
        <div class="notif-item-title">
          <template v-if="!item.read">
            <span class="notif-unread-dot" aria-hidden="true"></span>
            <span class="sr-only">Belum dibaca:</span>
          </template>
          {{ item.judul }}
        </div>
        <div class="notif-item-body">{{ item.pesan }}</div>
        <div class="notif-item-time">{{ formatDateTime(item.createdAt) }}</div>
      </NotificationLink>
      <div v-if="store.items.length === 0" class="notif-empty">
        <AppIcon name="inbox" />
        <div>Belum ada notifikasi</div>
      </div>
    </div>
  </details>
</template>

<style scoped>
.notif-item-body {
  overflow-wrap: anywhere;
}
/* The faint colour is too weak on the blue of unread items */
.notif-item-time {
  color: var(--c-text-2);
}
.notif-error {
  padding: var(--sp-2) var(--sp-4);
  font-size: var(--fs-xs);
  color: var(--c-danger);
}
</style>
