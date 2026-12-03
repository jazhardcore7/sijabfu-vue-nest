<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue';
import { useListPath, usePageData } from '../api/usePageData';
import type { UserListData } from '../api/users';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import ListFilterBar from '../components/ListFilterBar.vue';
import PageState from '../components/PageState.vue';
import PaginationNav from '../components/PaginationNav.vue';
import UserForm from '../components/UserForm.vue';
import { useFlashStore, type Flash } from '../stores/flash';

/** FR-USR-1, FR-SATKER-3 */
const { data, error, load } = usePageData<UserListData>(useListPath('admin/users'));

const notice = ref<Flash | null>(useFlashStore().take());
const alerts = useTemplateRef('alerts');
/** A new key makes the forms start with the stored values. */
const saves = ref(0);

/** The result gets the focus, so it is announced and in view. A refused form keeps its values. */
async function done(result: Flash) {
  if (result.type === 'success' && (await load())) saves.value += 1;
  notice.value = result;
  await nextTick();
  alerts.value?.focus();
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="user-cog" /> Daftar User</h1>
      <p class="page-header-desc">
        Cari user, filter role, ubah role dan satuan kerja, serta aktifkan atau nonaktifkan akun
      </p>
    </div>

    <div class="stack">
      <div ref="alerts" tabindex="-1" class="stack user-alerts">
        <AppAlert v-if="notice" :type="notice.type" :data-section="`notice-${notice.type}`">
          {{ notice.message }}
        </AppAlert>
        <PageState :error="error" :loading="!data" @retry="load" />
        <AppAlert
          v-if="data && data.satkerMissing > 0"
          type="warning"
          data-section="satker-missing"
        >
          {{ data.satkerMissing }} user belum memiliki data satuan kerja dan belum dapat mengajukan
          usulan. <RouterLink :to="{ query: { satker: 'kosong' } }">Tampilkan</RouterLink>
        </AppAlert>
      </div>

      <div v-if="data" class="card card--flush">
        <div class="card-header">
          <h2 class="card-title"><AppIcon name="users" /> User</h2>
          <span v-if="!error" class="group-count" role="status">{{ data.meta.total }} user</span>
        </div>

        <ListFilterBar
          :filters="data.filters"
          prefix="user"
          search-label="Cari nama, NIP, atau email"
          apply-label="Terapkan"
          reset-label="Reset"
        />

        <template v-if="!error">
          <EmptyState
            v-if="data.data.length === 0"
            icon="users"
            title="Tidak ada user yang sesuai filter."
          />
          <div v-else class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Nama &amp; NIP</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Satuan Kerja</th>
                  <th>Status</th>
                  <th>Ubah</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="user in data.data" :key="user.id" :data-user="user.id">
                  <td>
                    <div class="cell-strong">{{ user.name }}</div>
                    <div class="cell-sub">NIP {{ user.nip }}</div>
                  </td>
                  <td class="cell-sub">{{ user.email }}</td>
                  <td class="nowrap">{{ user.roleLabel }}</td>
                  <td class="nowrap" :data-satker="user.satkerTipe ?? 'kosong'">
                    <template v-if="user.satkerTipe">
                      <div>
                        {{ user.satkerLabel }}
                        <span v-if="user.satkerKode" class="cell-sub">({{ user.satkerKode }})</span>
                      </div>
                      <div v-if="user.provinsi" class="cell-sub">{{ user.provinsi }}</div>
                    </template>
                    <span v-else class="badge-muted">Belum diisi</span>
                  </td>
                  <td>
                    <span class="status-pill" :class="user.isActive ? 'aktif' : 'nonaktif'">
                      {{ user.isActive ? 'Aktif' : 'Nonaktif' }}
                    </span>
                  </td>
                  <td>
                    <UserForm :key="saves" :user="user" :filters="data.filters" @done="done" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <PaginationNav class="card-footer" :meta="data.meta" noun="user" />
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Stays below the sticky navbar when the result gets the focus */
.user-alerts {
  scroll-margin-top: 96px;
}
</style>
