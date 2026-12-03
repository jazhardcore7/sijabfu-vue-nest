import { ref, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import { useFlashStore } from '../stores/flash';
import { ApiError, apiGet } from './http';

/**
 * Data of a page, loaded at once. `load` refreshes it, keeps the old data meanwhile, and tells whether
 * it worked.
 */
export function usePageData<T>(path: string): {
  data: Ref<T | null>;
  error: Ref<string | null>;
  load: () => Promise<boolean>;
} {
  const flash = useFlashStore();
  const router = useRouter();
  const data = ref(null) as Ref<T | null>;
  const error = ref<string | null>(null);

  async function load() {
    error.value = null;
    try {
      data.value = await apiGet<T>(path);
      return true;
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      if (reason instanceof ApiError && reason.status === 403) {
        flash.show('error', message);
        await router.replace({ name: 'forbidden' });
      } else {
        error.value = message;
      }
      return false;
    }
  }

  void load();
  return { data, error, load };
}
