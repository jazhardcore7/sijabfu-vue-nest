<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef } from 'vue';
import { ApiError, apiPost } from '../api/http';
import type { NewUser, UserFilters } from '../api/users';
import type { Role } from '../stores/auth';
import AppAlert from './AppAlert.vue';
import FormField from './FormField.vue';

/**
 * Tambah User (stage 3): the only way to register a user, because SSO login never creates one.
 * No password: the account signs in through SSO with its NIP. The server checks every rule.
 */
const props = defineProps<{ id: string; filters: UserFilters; role?: Role }>();
const busy = defineModel<boolean>('busy', { required: true });
const emit = defineEmits<{ saved: [message: string] }>();

const values = reactive<NewUser>({
  nip: '',
  name: '',
  email: '',
  role: props.role ?? '',
  jabatan: '',
  unitKerja: '',
  satkerTipe: '',
  satkerKode: '',
  provinsiKode: '',
});
const errors = ref<Record<string, string[]>>({});
const failure = ref<string | null>(null);
const form = useTemplateRef('form');
/** `busy` changes only with the next render, too late for a second submit in the same tick. */
let sending = false;

/** The last option is a filter for empty ones, not a satker type. */
const satkerTypes = props.filters.satker.filter(({ value }) => value !== 'kosong');
const daerah = computed(() => values.satkerTipe === 'provinsi' || values.satkerTipe === 'kabkota');
/** Admin Provinsi and pegawai Daerah need a satker (FR-SATKER-3). */
const satkerWajib = computed(() => values.role === 'admin_satker' || daerah.value);

async function send() {
  if (busy.value || sending) return;
  busy.value = sending = true;
  errors.value = {};
  failure.value = null;
  try {
    const { message } = await apiPost<{ message: string }>('admin/users', values);
    emit('saved', message);
  } catch (reason) {
    if (reason instanceof ApiError && Object.keys(reason.errors).length > 0) {
      errors.value = reason.errors;
      await nextTick();
      form.value?.querySelector<HTMLElement>('[aria-invalid]')?.focus();
    } else {
      failure.value = reason instanceof Error ? reason.message : String(reason);
    }
  } finally {
    busy.value = sending = false;
  }
}
</script>

<template>
  <form :id="id" ref="form" data-form="tambah-user" novalidate @submit.prevent="send">
    <p class="cell-sub user-create-note">
      Akun baru masuk lewat SSO dengan NIP-nya. Tidak ada password yang perlu diisi.
    </p>
    <div class="reg-form-grid">
      <AppAlert v-if="failure" type="error" class="reg-full user-create-failure">
        {{ failure }}
      </AppAlert>
      <FormField :id="`${id}-nip`" v-slot="{ aria }" label="NIP" required :error="errors.nip?.[0]">
        <input
          :id="`${id}-nip`"
          v-model="values.nip"
          v-bind="aria"
          type="text"
          inputmode="numeric"
          maxlength="18"
          autocomplete="off"
          placeholder="18 digit"
          required
        />
      </FormField>
      <FormField
        :id="`${id}-role`"
        v-slot="{ aria }"
        label="Role"
        required
        :error="errors.role?.[0]"
      >
        <select :id="`${id}-role`" v-model="values.role" v-bind="aria" required>
          <option value="" disabled>Pilih role</option>
          <option v-for="{ value, label } in filters.role" :key="value" :value="value">
            {{ label }}
          </option>
        </select>
      </FormField>
      <FormField
        :id="`${id}-name`"
        v-slot="{ aria }"
        class="reg-full"
        label="Nama"
        required
        :error="errors.name?.[0]"
      >
        <input
          :id="`${id}-name`"
          v-model="values.name"
          v-bind="aria"
          type="text"
          maxlength="255"
          autocomplete="off"
          required
        />
      </FormField>
      <FormField
        :id="`${id}-email`"
        v-slot="{ aria }"
        class="reg-full"
        label="Email"
        required
        :error="errors.email?.[0]"
      >
        <input
          :id="`${id}-email`"
          v-model="values.email"
          v-bind="aria"
          type="email"
          maxlength="255"
          autocomplete="off"
          required
        />
      </FormField>
      <FormField
        :id="`${id}-jabatan`"
        v-slot="{ aria }"
        label="Jabatan"
        :error="errors.jabatan?.[0]"
      >
        <input
          :id="`${id}-jabatan`"
          v-model="values.jabatan"
          v-bind="aria"
          type="text"
          maxlength="255"
        />
      </FormField>
      <FormField
        :id="`${id}-unit`"
        v-slot="{ aria }"
        label="Unit Kerja"
        :error="errors.unitKerja?.[0]"
      >
        <input
          :id="`${id}-unit`"
          v-model="values.unitKerja"
          v-bind="aria"
          type="text"
          maxlength="255"
          placeholder="Contoh: BPS Provinsi Jawa Tengah"
        />
      </FormField>
      <FormField
        :id="`${id}-satker`"
        v-slot="{ aria }"
        label="Tipe Satuan Kerja"
        :required="satkerWajib"
        :error="errors.satkerTipe?.[0]"
      >
        <select :id="`${id}-satker`" v-model="values.satkerTipe" v-bind="aria">
          <option value="">Belum diisi</option>
          <option v-for="{ value, label } in satkerTypes" :key="value" :value="value">
            {{ label }}
          </option>
        </select>
      </FormField>
      <FormField
        :id="`${id}-kode`"
        v-slot="{ aria }"
        label="Kode Satker"
        :required="daerah"
        :error="errors.satkerKode?.[0]"
      >
        <input
          :id="`${id}-kode`"
          v-model="values.satkerKode"
          v-bind="aria"
          type="text"
          inputmode="numeric"
          maxlength="4"
          placeholder="Contoh: 3300"
        />
      </FormField>
      <FormField
        :id="`${id}-prov`"
        v-slot="{ aria }"
        class="reg-full"
        label="Provinsi"
        :error="errors.provinsiKode?.[0]"
      >
        <select :id="`${id}-prov`" v-model="values.provinsiKode" v-bind="aria">
          <option value="">Dari kode satker</option>
          <option v-for="{ value, label } in filters.provinsi" :key="value" :value="value">
            {{ label }}
          </option>
        </select>
      </FormField>
    </div>
  </form>
</template>

<style scoped>
.user-create-note {
  margin-bottom: var(--sp-4);
}
.user-create-failure {
  margin-bottom: var(--sp-4);
}
</style>
