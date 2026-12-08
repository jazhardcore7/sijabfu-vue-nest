<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { TabulasiData } from '../api/tabulasi';
import { useListPath, usePageData } from '../api/usePageData';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import PageState from '../components/PageState.vue';

/** Rekap usulan per satker, filtered by JF and year in the address, with a CSV of the same table. */
const { data, error, load } = usePageData<TabulasiData>(useListPath('tabulasi'));

const route = useRoute();
const router = useRouter();
const values = reactive({ jf: '', tahun: '' });
watch(
  () => route.query,
  (query) => {
    values.jf = String(query.jf ?? '');
    values.tahun = String(query.tahun ?? '');
  },
  { immediate: true },
);

function apply() {
  const query = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''));
  void router.push({ query });
}

/** The filters the server applied, so the file is the table shown. */
const eksporUrl = computed(() => {
  const params = new URLSearchParams();
  if (data.value?.jf) params.set('jf', data.value.jf);
  if (data.value?.tahun) params.set('tahun', String(data.value.tahun));
  const query = params.toString();
  return `/api/tabulasi/ekspor${query ? `?${query}` : ''}`;
});
</script>

<template>
  <div class="tab-page">
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="table" /> Tabulasi</h1>
      <p class="page-header-desc">
        Rekap usulan per satuan kerja dan status, dikelompokkan per provinsi.
      </p>
    </div>

    <div class="stack">
      <PageState :error="error" :loading="!data" @retry="load" />

      <div v-if="data" class="card card--flush">
        <form class="filter-bar" data-form="tabulasi-filter" @submit.prevent="apply">
          <label for="tab-jf" class="sr-only">Jabatan Fungsional</label>
          <select id="tab-jf" v-model="values.jf" class="filter-select">
            <option value="">-- Semua JF --</option>
            <option v-for="jf in data.options.jf" :key="jf" :value="jf">{{ jf }}</option>
          </select>
          <label for="tab-tahun" class="sr-only">Tahun</label>
          <select id="tab-tahun" v-model="values.tahun" class="filter-select">
            <option value="">-- Semua Tahun --</option>
            <option v-for="tahun in data.options.tahun" :key="tahun" :value="String(tahun)">
              {{ tahun }}
            </option>
          </select>
          <button type="submit" class="btn btn--primary">Terapkan</button>
          <RouterLink
            v-if="route.query.jf || route.query.tahun"
            :to="{ query: {} }"
            class="btn btn--secondary"
            data-action="reset"
            >Reset</RouterLink
          >
          <a class="btn btn--secondary tab-export" :href="eksporUrl" download data-action="ekspor">
            <AppIcon name="download" /> Ekspor CSV
          </a>
        </form>

        <template v-if="!error">
          <EmptyState
            v-if="data.groups.length === 0"
            title="Belum ada usulan yang sesuai filter."
          />
          <div v-else class="table-wrap">
            <table class="table tab-table">
              <thead>
                <tr>
                  <th scope="col">Satuan Kerja</th>
                  <th v-for="s in data.statuses" :key="s.key" scope="col" class="num">
                    {{ s.label }}
                  </th>
                  <th scope="col" class="num">Total</th>
                  <th scope="col" class="num">% Selesai</th>
                </tr>
              </thead>
              <tbody v-for="group in data.groups" :key="group.key" :data-group="group.key">
                <tr class="tab-group">
                  <th :colspan="data.statuses.length + 3" scope="rowgroup">{{ group.label }}</th>
                </tr>
                <tr v-for="row in group.rows" :key="row.key" :data-satker="row.key">
                  <th scope="row" class="tab-satker">{{ row.satker }}</th>
                  <td v-for="s in data.statuses" :key="s.key" class="num">
                    {{ row.counts[s.key] }}
                  </td>
                  <td class="num cell-strong">{{ row.total }}</td>
                  <td class="num">{{ row.persenSelesai }}%</td>
                </tr>
              </tbody>
              <tfoot>
                <tr class="tab-total" data-row="total">
                  <th scope="row">Total</th>
                  <td v-for="s in data.statuses" :key="s.key" class="num">
                    {{ data.total.counts[s.key] }}
                  </td>
                  <td class="num">{{ data.total.total }}</td>
                  <td class="num">{{ data.total.persenSelesai }}%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tab-export {
  margin-left: auto;
}
.tab-table .num {
  text-align: right;
  white-space: nowrap;
}
/* Row headers are names, not column titles */
.tab-table th[scope='row'] {
  text-align: left;
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  letter-spacing: normal;
  text-transform: none;
  color: var(--c-text);
  background: var(--c-surface);
}
.tab-satker {
  padding-left: var(--sp-6);
}
.tab-group th {
  background: var(--c-surface-2);
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--c-text-muted);
}
.tab-total th,
.tab-total td {
  border-top: 2px solid var(--c-border-strong);
  font-weight: var(--fw-bold);
  color: var(--c-text);
}
@media (max-width: 640px) {
  .tab-export {
    margin-left: 0;
  }
}
</style>
