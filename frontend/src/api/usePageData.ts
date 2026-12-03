import {
  computed,
  ref,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue';
import {
  useRoute,
  useRouter,
  type RouteLocationNormalizedLoaded,
  type RouteLocationRaw,
} from 'vue-router';
import { useFlashStore } from '../stores/flash';
import { ApiError, apiGet } from './http';

interface PageOptions {
  /** A 404 opens the 404 page: for a page about one record. */
  notFoundPage?: boolean;
  /** A 422 opens this page, with the reason. */
  refusedRoute?: RouteLocationRaw;
}

/**
 * Data of a page, loaded at once and again when the path changes. `load` refreshes it, keeps the old
 * data meanwhile, and tells whether it worked.
 */
export function usePageData<T>(
  path: MaybeRefOrGetter<string>,
  { notFoundPage = false, refusedRoute }: PageOptions = {},
): {
  data: Ref<T | null>;
  error: Ref<string | null>;
  load: () => Promise<boolean>;
} {
  const flash = useFlashStore();
  const router = useRouter();
  const { name } = useRoute();
  const data = ref(null) as Ref<T | null>;
  const error = ref<string | null>(null);
  let latest = 0;

  async function load() {
    const request = ++latest;
    error.value = null;
    try {
      const result = await apiGet<T>(toValue(path));
      // A slow answer must not replace that of a newer request
      if (request === latest) data.value = result;
      return true;
    } catch (reason) {
      const left = router.currentRoute.value.name !== name;
      if (request !== latest || left) return false;
      const message = reason instanceof Error ? reason.message : String(reason);
      if (reason instanceof ApiError && reason.status === 403) {
        flash.show('error', message);
        await router.replace({ name: 'forbidden' });
      } else if (refusedRoute && reason instanceof ApiError && reason.status === 422) {
        flash.show('error', message);
        await router.replace(refusedRoute);
      } else if (notFoundPage && reason instanceof ApiError && reason.status === 404) {
        // Keeps the address
        const { path: current, query } = router.currentRoute.value;
        await router.replace({
          name: 'not-found',
          params: { path: current.slice(1).split('/') },
          query,
        });
      } else {
        error.value = message;
      }
      return false;
    }
  }

  watch(() => toValue(path), load, { immediate: true });
  return { data, error, load };
}

/** API path that follows the address, but only while this page is shown. */
export function useRoutePath(
  toPath: (route: RouteLocationNormalizedLoaded) => string,
): ComputedRef<string> {
  const route = useRoute();
  const { name } = route;
  return computed<string>((previous) =>
    route.name === name || previous === undefined ? toPath(route) : previous,
  );
}

/** Path of a list: the filters and page number of the address are those of the API. */
export function useListPath(endpoint: string): ComputedRef<string> {
  return useRoutePath(
    ({ fullPath }) => endpoint + new URL(fullPath, window.location.origin).search,
  );
}
