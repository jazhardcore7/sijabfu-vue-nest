<script setup lang="ts">
import { computed } from 'vue';
import type { PageMeta } from '../api/staff';

/** Previous and next page, in the address next to the filters. Nothing when there is one page. */
const props = withDefaults(defineProps<{ meta: PageMeta; noun?: string }>(), { noun: 'usulan' });

const last = computed(() => Math.ceil(props.meta.total / props.meta.perPage));
const from = computed(() => (props.meta.page - 1) * props.meta.perPage + 1);
const to = computed(() => Math.min(props.meta.page * props.meta.perPage, props.meta.total));
</script>

<template>
  <div v-if="last > 1" class="pagination-wrap">
    <nav class="pagination" aria-label="Halaman">
      <span class="pagination-info">
        Menampilkan {{ from }}–{{ to }} dari {{ meta.total }} {{ noun }}
      </span>
      <RouterLink
        v-if="meta.page > 1"
        :to="{ query: { ...$route.query, page: meta.page - 1 } }"
        class="btn btn--secondary btn--sm"
        rel="prev"
      >
        Sebelumnya
      </RouterLink>
      <RouterLink
        v-if="meta.page < last"
        :to="{ query: { ...$route.query, page: meta.page + 1 } }"
        class="btn btn--secondary btn--sm"
        rel="next"
      >
        Berikutnya
      </RouterLink>
    </nav>
  </div>
</template>

<style scoped>
.pagination {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  flex-wrap: wrap;
}
.pagination-info {
  margin-right: auto;
  color: var(--c-text-muted);
}
</style>
