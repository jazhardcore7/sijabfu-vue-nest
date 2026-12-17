<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useListPath, usePageData } from '../api/usePageData';
import type { UserListData } from '../api/users';
import AppAlert from '../components/AppAlert.vue';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import ListFilterBar from '../components/ListFilterBar.vue';
import ModalDialog from '../components/ModalDialog.vue';
import PageState from '../components/PageState.vue';
import PaginationNav from '../components/PaginationNav.vue';
import UserCreateForm from '../components/UserCreateForm.vue';
import UserForm from '../components/UserForm.vue';
import type { Role } from '../stores/auth';
import { useFlashStore, type Flash } from '../stores/flash';

/** FR-USR-1, FR-SATKER-3, and Tambah User (stage 3) */
const route = useRoute();
const router = useRouter();
const { data, error, load } = usePageData<UserListData>(useListPath('admin/users'));

/** Short names, as in the header badge. */
const ROLE_BADGE: Partial<Record<Role, string>> = {
  tim_jf: 'Admin JF',
  admin_satker: 'Admin Provinsi',
};
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((word) => /^[A-Za-z]/.test(word))
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

/** `?tambah` opens the form, as "Tambah User" on the dashboard; `?tambah=<role>` picks that role. */
const tambah = ref(false);
const busy = ref(false);
/** Counts the openings, so the form always starts empty. */
const openings = ref(0);
const tambahRole = computed(() => {
  const role = route.query.tambah;
  return data.value?.filters.role.some(({ value }) => value === role) ? (role as Role) : undefined;
});
async function openTambah() {
  openings.value += 1;
  await nextTick();
  tambah.value = true;
}
watch(
  () => [route.query.tambah, data.value !== null] as const,
  ([role, loaded]) => {
    if (role !== undefined && loaded && !tambah.value) void openTambah();
  },
  { immediate: true },
);
/** Closing the form drops `?tambah`, so a reload does not open it again. */
watch(tambah, async (open) => {
  if (!open && route.query.tambah !== undefined) {
    const query = Object.fromEntries(
      Object.entries(route.query).filter(([key]) => key !== 'tambah'),
    );
    await router.replace({ query });
  }
});
/** Esc must not hide the answer to a running request. */
function keepWhileBusy(event: Event) {
  if (busy.value) event.preventDefault();
}
async function added(message: string) {
  tambah.value = false;
  await done({ type: 'success', message });
}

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
    <div class="page-header user-header">
      <div>
        <h1 class="page-header-title"><AppIcon name="user-cog" /> Daftar User</h1>
        <p class="page-header-desc">
          Tambah akun, cari user, ubah role dan satuan kerja, serta aktifkan atau nonaktifkan akun.
        </p>
      </div>
      <button
        type="button"
        class="btn btn--primary"
        data-action="tambah-user"
        :disabled="!data"
        @click="openTambah"
      >
        <AppIcon name="user-plus" /> Tambah User
      </button>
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
                  <th scope="col">Nama &amp; NIP</th>
                  <th scope="col">Email</th>
                  <th scope="col">Role</th>
                  <th scope="col">Satuan Kerja</th>
                  <th scope="col">Status</th>
                  <th scope="col">Ubah</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="user in data.data" :key="user.id" :data-user="user.id">
                  <td>
                    <div class="user-cell">
                      <span class="user-avatar" aria-hidden="true">{{ initials(user.name) }}</span>
                      <div class="min-w-0">
                        <div class="cell-strong">{{ user.name }}</div>
                        <div class="cell-sub">NIP {{ user.nip }}</div>
                      </div>
                    </div>
                  </td>
                  <td class="cell-sub">{{ user.email }}</td>
                  <td class="nowrap">
                    <span class="level-badge" :data-level="user.role" :title="user.roleLabel">
                      {{ ROLE_BADGE[user.role] ?? user.roleLabel }}
                    </span>
                  </td>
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

    <ModalDialog
      v-model:open="tambah"
      :title="tambahRole === 'admin_satker' ? 'Tambah Admin Provinsi' : 'Tambah User'"
      class="modal--wide"
      @cancel="keepWhileBusy"
    >
      <UserCreateForm
        v-if="data"
        id="user-baru"
        :key="openings"
        v-model:busy="busy"
        :filters="data.filters"
        :role="tambahRole"
        @saved="added"
      />
      <template #footer>
        <button type="button" class="btn btn--secondary" :disabled="busy" @click="tambah = false">
          Batal
        </button>
        <button
          type="submit"
          form="user-baru"
          class="btn btn--primary"
          :disabled="busy"
          :aria-busy="busy"
        >
          <AppIcon name="user-plus" /> Tambah
        </button>
      </template>
    </ModalDialog>
  </div>
</template>

<style scoped>
/* Stays below the sticky navbar when the result gets the focus */
.user-alerts {
  scroll-margin-top: 96px;
}
.user-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--sp-4);
}
.user-cell {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
}
.user-avatar {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--c-sidebar-active);
  color: var(--c-sidebar-active-text);
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
}
</style>
