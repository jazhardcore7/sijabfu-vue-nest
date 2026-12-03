<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import type { RegulasiData } from '../api/regulasi';
import { usePageData, useRoutePath } from '../api/usePageData';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import FileActions from '../components/FileActions.vue';
import PageState from '../components/PageState.vue';
import { useAuthStore } from '../stores/auth';

/** Regulations by category, for every role (FR-REG-1). */
const route = useRoute();
const router = useRouter();
const { user } = useAuthStore();
const isStaff = user?.role === 'tim_jf' || user?.role === 'super_admin';

const { data, error, load } = usePageData<RegulasiData>(
  // Only the search: the category only hides groups
  useRoutePath(({ query }) =>
    query.q ? `regulasi?${new URLSearchParams({ q: String(query.q) })}` : 'regulasi',
  ),
);

const total = computed(() => data.value?.data.reduce((sum, { items }) => sum + items.length, 0));
/** Null, also for an unknown category: all of them. */
const kategori = computed(
  () => data.value?.data.find((group) => group.kategori === route.query.kategori)?.kategori ?? null,
);
const shown = computed(() =>
  data.value?.data.filter((group) => [null, group.kategori].includes(kategori.value)),
);

const q = ref('');
let typing: ReturnType<typeof setTimeout> | undefined;
watch(
  () => String(route.query.q ?? ''),
  (asked) => {
    // Not while the user types on
    if (typing === undefined && asked !== q.value.trim()) q.value = asked;
  },
  { immediate: true },
);

function stopTyping() {
  clearTimeout(typing);
  typing = undefined;
}
onBeforeRouteLeave(stopTyping);

function show(next: string | null, replace = false) {
  stopTyping();
  const query = { q: q.value.trim() || undefined, kategori: next ?? undefined };
  void router[replace ? 'replace' : 'push']({ query });
}

function typed() {
  stopTyping();
  typing = setTimeout(() => show(kategori.value, true), 300);
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="book" /> Regulasi SIGMA JF</h1>
      <p class="page-header-desc">
        Daftar peraturan (Peraturan Kepala BPS, MenPAN-RB, Peraturan BKN), download dan preview
        peraturan
      </p>
    </div>

    <div class="regulasi-container">
      <AppAlert type="warning" class="disclaimer-box">
        <strong>Catatan:</strong> Dokumen regulasi yang ditampilkan bersifat informatif. Untuk versi
        resmi dan terbaru, silakan unduh dari situs resmi BPS RI (<a
          href="https://www.bps.go.id"
          target="_blank"
          rel="noopener noreferrer"
          >www.bps.go.id</a
        >) atau JDIH BKN. Regulasi dapat berubah sewaktu-waktu mengikuti peraturan perundangan yang
        berlaku.
      </AppAlert>

      <form class="regulasi-search" role="search" @submit.prevent="show(kategori)">
        <div class="search-input-wrapper">
          <AppIcon name="search" class="search-icon" />
          <label for="regulasi-q" class="sr-only">Cari judul atau nomor peraturan</label>
          <input
            id="regulasi-q"
            v-model="q"
            type="search"
            class="search-input"
            placeholder="Cari judul atau nomor peraturan..."
            @input="typed"
          />
        </div>
        <button type="submit" class="btn btn--primary">Cari</button>
        <RouterLink
          v-if="isStaff"
          :to="{ name: 'admin.regulasi.index' }"
          class="btn btn--secondary"
          data-action="kelola-regulasi"
        >
          <AppIcon name="pencil" /> Kelola Regulasi
        </RouterLink>
      </form>

      <PageState :error="error" :loading="!data" @retry="load" />

      <template v-if="data && !error">
        <div class="kategori-filter" role="group" aria-label="Filter kategori">
          <button
            type="button"
            class="filter-btn"
            :aria-pressed="kategori === null"
            @click="show(null)"
          >
            Semua
          </button>
          <button
            v-for="group in data.data"
            :key="group.kategori"
            type="button"
            class="filter-btn"
            :aria-pressed="kategori === group.kategori"
            @click="show(group.kategori)"
          >
            {{ group.kategori }}
          </button>
        </div>
        <p class="sr-only" role="status">{{ total }} peraturan ditemukan</p>

        <section
          v-for="group in shown"
          :key="group.kategori"
          class="regulasi-group card card--flush"
          :data-kategori="group.kategori"
        >
          <div class="card-header">
            <h2 class="card-title"><AppIcon name="book" /> {{ group.kategori }}</h2>
            <span class="group-count">{{ group.items.length }} peraturan</span>
          </div>
          <EmptyState
            v-if="group.items.length === 0"
            :title="
              route.query.q ? 'Belum ada peraturan yang sesuai pencarian.' : 'Belum ada peraturan.'
            "
          />
          <div v-else class="table-wrap">
            <table class="table regulasi-table">
              <thead>
                <tr>
                  <th class="col-nomor">Nomor Peraturan</th>
                  <th>Tentang / Perihal</th>
                  <th class="col-tahun">Tahun</th>
                  <th class="col-aksi">Preview / Unduh</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in group.items" :key="item.id" :data-regulasi="item.id">
                  <td class="reg-nomor">{{ item.nomor }}</td>
                  <td class="reg-tentang">{{ item.judul }}</td>
                  <td>
                    <span class="tahun-badge">{{ item.tahun }}</span>
                  </td>
                  <td>
                    <div v-if="item.hasFile" class="btn-group-reg">
                      <FileActions :id="item.id" type="regulasi" :label="item.nomor" primary />
                    </div>
                    <span v-else class="badge-muted" data-section="file-belum-tersedia">
                      File belum tersedia
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>
