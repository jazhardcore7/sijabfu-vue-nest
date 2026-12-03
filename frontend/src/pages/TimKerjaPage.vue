<script setup lang="ts">
import { initials, type TimKerjaData } from '../api/tim-kerja';
import { usePageData } from '../api/usePageData';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import PageState from '../components/PageState.vue';

/** Active Tim JF users (FR-TK-1). */
const { data, error, load } = usePageData<TimKerjaData>('tim-kerja');
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="users" /> Tim Kerja Pembinaan JF</h1>
      <p class="page-header-desc">
        Daftar Tim Pembinaan, profile Tim Pembinaan, dan Chat Box untuk komunikasi 2 arah
      </p>
    </div>

    <div class="tim-header-card">
      <div class="tim-header-content">
        <h2 class="tim-header-title">Tim Pembinaan JF BPS RI</h2>
        <p class="tim-header-desc">
          Tim Pembinaan JF BPS RI Pusat bertugas untuk melakukan pembinaan, pengawasan, dan
          fasilitasi pengusulan serta pengembangan seluruh Jabatan Fungsional di seluruh satuan
          kerja BPS.
        </p>
      </div>
      <div v-if="data" class="stat tim-stat">
        <div class="stat-value tim-stat-num" :data-jumlah-anggota="data.data.length">
          {{ data.data.length }}
        </div>
        <div class="stat-label tim-stat-label">Anggota Tim</div>
      </div>
    </div>

    <PageState :error="error" :loading="!data" @retry="load" />
    <template v-if="data">
      <div v-if="data.data.length === 0" class="card">
        <EmptyState
          icon="users"
          title="Belum ada anggota Tim Pembinaan JF yang terdaftar."
          class="tim-empty"
        />
      </div>
      <ul v-else class="tim-grid">
        <li v-for="anggota in data.data" :key="anggota.id">
          <RouterLink
            :to="{ name: 'tim-kerja.show', params: { id: anggota.id } }"
            class="tim-card"
            :data-anggota="anggota.id"
          >
            <span class="tim-avatar" aria-hidden="true">{{ initials(anggota.name) }}</span>
            <span class="tim-card-body">
              <span class="tim-nama">{{ anggota.name }}</span>
              <span class="tim-nip">NIP. {{ anggota.nip }}</span>
              <span class="tim-jabatan jabatan-anggota">
                <AppIcon name="user" /> {{ anggota.jabatan ?? 'Tim Pembinaan JF' }}
              </span>
              <span v-if="anggota.bidang" class="tim-bidang">
                <AppIcon name="dashboard" /> {{ anggota.bidang }}
              </span>
              <span class="tim-profile-link"> Lihat Profile <AppIcon name="chevron-right" /> </span>
            </span>
          </RouterLink>
        </li>
      </ul>
    </template>

    <section class="card contact-card">
      <div class="card-header">
        <h2 class="card-title"><AppIcon name="send" /> Hubungi Tim Kami</h2>
      </div>
      <dl class="contact-grid card-body">
        <div class="contact-item">
          <AppIcon name="message" />
          <div>
            <dt>Email</dt>
            <dd>jabatanfungsional@bps.go.id</dd>
          </div>
        </div>
        <div class="contact-item">
          <AppIcon name="bell" />
          <div>
            <dt>Telepon</dt>
            <dd>(021) 3841195 ext. 3xxxx</dd>
          </div>
        </div>
        <div class="contact-item">
          <AppIcon name="home" />
          <div>
            <dt>Alamat</dt>
            <dd>Gedung 3 Lt. 2, BPS RI, Jakarta</dd>
          </div>
        </div>
        <div class="contact-item">
          <AppIcon name="clock" />
          <div>
            <dt>Jam Operasional</dt>
            <dd>Senin–Jumat, 08.00–16.00 WIB</dd>
          </div>
        </div>
      </dl>
    </section>
  </div>
</template>
