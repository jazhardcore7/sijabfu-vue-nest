<script setup lang="ts">
import { computed } from 'vue';
import { initials, type ProfileData } from '../api/tim-kerja';
import { usePageData, useRoutePath } from '../api/usePageData';
import AppIcon from '../components/AppIcon.vue';
import PageState from '../components/PageState.vue';
import { useAuthStore } from '../stores/auth';

/** Profile of one Tim JF user (FR-TK-1). */
const auth = useAuthStore();
const { data, error, load } = usePageData<ProfileData>(
  useRoutePath(({ params }) => `tim-kerja/${String(params.id)}`),
  { notFoundPage: true },
);
const anggota = computed(() => data.value?.data);
/** Staff have no thread of their own. */
const mayChat = computed(() => ['pegawai', 'admin_satker'].includes(auth.user?.role ?? ''));
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="user" /> Profile Tim Pembinaan</h1>
      <p class="page-header-desc">
        <RouterLink :to="{ name: 'tim-kerja' }" class="link-back">
          <AppIcon name="arrow-left" /> Daftar Tim Pembinaan
        </RouterLink>
      </p>
    </div>

    <PageState :error="error" :loading="!data" @retry="load" />
    <div v-if="anggota && !error" class="card tp-card" :data-profile="anggota.id">
      <div class="tp-top">
        <div class="tim-avatar tp-avatar" data-section="foto" aria-hidden="true">
          {{ initials(anggota.name) }}
        </div>
        <div>
          <h2 class="tp-name">{{ anggota.name }}</h2>
          <div class="tp-sub">{{ anggota.jabatan ?? 'Tim Pembinaan JF' }}</div>
        </div>
      </div>
      <dl class="tp-grid">
        <div>
          <dt>Nama</dt>
          <dd>{{ anggota.name }}</dd>
        </div>
        <div>
          <dt>NIP</dt>
          <dd>{{ anggota.nip }}</dd>
        </div>
        <div>
          <dt>Jabatan</dt>
          <dd>{{ anggota.jabatan ?? '-' }}</dd>
        </div>
        <div>
          <dt>Bidang</dt>
          <dd>{{ anggota.bidang ?? '-' }}</dd>
        </div>
        <div class="tp-full">
          <dt>Kontak</dt>
          <dd>{{ anggota.kontak }}</dd>
        </div>
      </dl>
      <div class="card-footer tp-actions">
        <RouterLink
          v-if="mayChat"
          :to="{ name: 'chat.index' }"
          class="btn btn--primary"
          data-action="chat-tim"
        >
          <AppIcon name="message" /> Chat dengan Tim Pembinaan
        </RouterLink>
        <RouterLink :to="{ name: 'tim-kerja' }" class="btn btn--secondary">
          <AppIcon name="arrow-left" /> Kembali
        </RouterLink>
      </div>
    </div>
  </div>
</template>
