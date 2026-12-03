import { defineStore } from 'pinia';
import { ref } from 'vue';
import { apiGet, apiPost } from '../api/http';

export interface NotificationItem {
  id: number;
  judul: string;
  /** Plain text: never use v-html for it. */
  pesan: string;
  /** Path inside this app. */
  url: string;
  read: boolean;
  createdAt: string;
}

/** The bell: 10 latest notifications and the unread count (FR-NOT-1). */
export const useNotificationsStore = defineStore('notifications', () => {
  const items = ref<NotificationItem[]>([]);
  const unread = ref(0);
  let latest = 0;

  /** For the next user. */
  function clear() {
    latest += 1;
    items.value = [];
    unread.value = 0;
  }

  /** A failure keeps the old list: the next page asks again. */
  async function refresh() {
    const request = ++latest;
    try {
      const result = await apiGet<{ data: NotificationItem[]; unread: number }>('notifications');
      if (request !== latest) return;
      items.value = result.data;
      unread.value = result.unread;
    } catch {
      // The bell is not worth an error message
    }
  }

  /** Marks one read; returns the path it leads to. */
  async function open(id: number): Promise<string> {
    return (await apiPost<{ url: string }>(`notifications/${id}/read`)).url;
  }

  async function readAll() {
    await apiPost('notifications/read-all');
    await refresh();
  }

  return { items, unread, clear, refresh, open, readAll };
});
