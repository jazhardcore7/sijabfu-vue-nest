import { onBeforeUnmount, onMounted } from 'vue';

const INTERVAL_MS = 5000;

/** Calls `poll` 5 seconds after its previous answer, until the component is left (FR-CHAT-1). */
export function usePolling(poll: () => Promise<unknown>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  function schedule() {
    timer = setTimeout(() => {
      void poll().finally(() => {
        if (!stopped) schedule();
      });
    }, INTERVAL_MS);
  }

  onMounted(schedule);
  onBeforeUnmount(() => {
    stopped = true;
    clearTimeout(timer);
  });
}
