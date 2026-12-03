import { defineStore } from 'pinia';
import { ref } from 'vue';

export interface Flash {
  type: 'success' | 'warning' | 'error' | 'info';
  message: string;
}

/** One message for the next page, such as the welcome text after login. */
export const useFlashStore = defineStore('flash', () => {
  const current = ref<Flash | null>(null);

  function show(type: Flash['type'], message: string) {
    current.value = { type, message };
  }

  /** Returns the message once. */
  function take(): Flash | null {
    const flash = current.value;
    current.value = null;
    return flash;
  }

  /** Only an error is for the 403 page; a welcome text waits for the next page. */
  function takeError(): string | null {
    return current.value?.type === 'error' ? (take()?.message ?? null) : null;
  }

  return { show, take, takeError };
});
