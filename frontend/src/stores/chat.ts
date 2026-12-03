import { defineStore } from 'pinia';
import { ref } from 'vue';
import { apiGet } from '../api/http';

/** Unread messages, for the badge of the chat menu items (PRD 3.3). */
export const useChatStore = defineStore('chat', () => {
  const unread = ref(0);
  let latest = 0;

  function set(count: number) {
    // An answer that is still on its way is older than this
    latest += 1;
    unread.value = count;
  }

  /** A failure keeps the old count: the badge is not worth an error message. */
  async function refresh() {
    const request = ++latest;
    try {
      const { count } = await apiGet<{ count: number }>('chat/unread-count');
      if (request === latest) unread.value = count;
    } catch {
      // The next page asks again
    }
  }

  return { unread, set, refresh };
});
