<script setup lang="ts">
import { computed, useId } from 'vue';
import type { TimJfDashboardData } from '../api/dashboard';
import { useAuthStore } from '../stores/auth';
import AppIcon from './AppIcon.vue';
import DashboardJfFilter from './DashboardJfFilter.vue';
import DashboardRingkasan from './DashboardRingkasan.vue';
import DashboardTracking from './DashboardTracking.vue';
import EmptyState from './EmptyState.vue';

/**
 * Dashboard of Tim Pembinaan JF, also for Super Admin and Pimpinan (stage 3). The JF filter is in
 * the address and goes to the server.
 */
const props = defineProps<{ data: TimJfDashboardData }>();

const auth = useAuthStore();
/** The server refuses Verifikasi to Pimpinan. */
const bukaVerifikasi = computed(() => auth.user?.role !== 'pimpinan');
/** Only a Super Admin adds accounts. */
const bolehTambah = computed(() => auth.user?.role === 'super_admin');
const angka = new Intl.NumberFormat('id-ID');
const kosong = computed(() => props.data.ringkasan.total === 0);

/** The line chart: 12 months, the highest one marked; every other month is labelled. */
const W = 640;
const H = 200;
const PAD = { top: 20, right: 12, bottom: 30, left: 12 };
const gradientId = `tj-area-${useId()}`;
const tren = computed(() => {
  const bars = props.data.tren;
  const max = Math.max(...bars.map((b) => b.value), 0);
  const top = Math.max(4, Math.ceil((max * 1.15) / 4) * 4);
  const stepX = (W - PAD.left - PAD.right) / Math.max(1, bars.length - 1);
  const y = (value: number) => PAD.top + (1 - value / top) * (H - PAD.top - PAD.bottom);
  const puncak = max > 0 ? bars.findIndex((b) => b.value === max) : -1;
  const points = bars.map((bar, i) => ({
    ...bar,
    x: PAD.left + i * stepX,
    y: y(bar.value),
    bulan: bar.label.slice(0, 3),
    berlabel: i % 2 === 0 || i === bars.length - 1 || i === puncak,
  }));
  const line = points.map((p) => `${p.x},${p.y}`).join(' ');
  const base = H - PAD.bottom;
  const area = points.length
    ? `M${points[0].x},${base} L${line.replaceAll(' ', ' L')} L${points.at(-1)!.x},${base} Z`
    : '';
  const grid = [1, 2, 3].map((i) => y((top / 4) * i));
  return { points, puncak, line, area, grid, base, max };
});

/** "Jan – Des 2026", or both years when the months cross one. */
const rentang = computed(() => {
  const first = props.data.tren[0]?.label;
  const last = props.data.tren.at(-1)?.label;
  if (!first || !last) return '';
  return first.slice(-4) === last.slice(-4)
    ? `${first.slice(0, 3)} – ${last}`
    : `${first} – ${last}`;
});
</script>

<template>
  <section class="dash-wrap tj" data-section="dashboard-tim-jf">
    <header class="tj-head">
      <p class="tj-eyebrow">Selamat datang</p>
      <h1 class="tj-name">{{ auth.user?.name }}</h1>
      <p class="tj-tagline">Bersama membina, mengembangkan, dan mewujudkan ASN yang profesional.</p>
    </header>

    <DashboardJfFilter
      :jf="data.jf"
      :options="data.jfOptions"
      note="Seluruh data di bawah mengikuti JF yang dipilih."
    />

    <div v-if="kosong" class="dash-card" data-section="empty-jf">
      <EmptyState
        icon="inbox"
        :title="data.jf ? `Belum ada usulan JF ${data.jf}` : 'Belum ada usulan'"
      >
        <template v-if="data.jf">
          Belum ada usulan terkirim untuk jabatan fungsional ini.
          <RouterLink :to="{ query: {} }" class="tj-link">Tampilkan semua JF</RouterLink>
        </template>
        <template v-else>Usulan yang dikirim pegawai akan tampil di sini.</template>
      </EmptyState>
    </div>

    <template v-else>
      <DashboardRingkasan :ringkasan="data.ringkasan" />

      <div class="tj-row tj-row--mid">
        <DashboardTracking
          title="Tracking Progress Usulan"
          :meta="`${data.tracking.length} pengusul utama`"
          :rows="data.tracking"
        />

        <article class="dash-card tj-card" data-section="perlu-perhatian">
          <div class="tj-card-head">
            <h2 class="tj-card-title">Perlu Perhatian</h2>
            <p class="tj-muted tj-head-right">
              <span data-value="tertunda"
                >{{ angka.format(data.perluPerhatian.total) }} usulan tertunda</span
              >
              <template v-if="bukaVerifikasi">
                <span aria-hidden="true">·</span>
                <RouterLink
                  :to="{ name: 'verifikasi.index' }"
                  class="tj-link"
                  data-action="lihat-semua"
                  >Lihat semua</RouterLink
                >
              </template>
            </p>
          </div>
          <ul v-if="data.perluPerhatian.items.length" class="tj-attn">
            <li v-for="item in data.perluPerhatian.items" :key="item.id" :data-id="item.id">
              <div class="tj-attn-main">
                <p class="tj-attn-name">{{ item.namaLengkap }}</p>
                <p class="tj-muted tj-attn-satker">{{ item.satker }}</p>
              </div>
              <span class="tj-badge" :data-status="item.statusKey">
                {{
                  item.statusKey === 'perbaikan' ? 'Perlu perbaikan' : `Menunggu ${item.hari} hari`
                }}
              </span>
              <RouterLink
                v-if="bukaVerifikasi"
                :to="{ name: 'verifikasi.show', params: { id: item.id } }"
                class="tj-link tj-open"
                data-action="buka"
                :aria-label="`Buka usulan ${item.namaLengkap}`"
                >Buka</RouterLink
              >
            </li>
          </ul>
          <p v-else class="tj-muted">Tidak ada usulan yang menunggu verifikasi atau perbaikan.</p>
        </article>
      </div>
    </template>

    <div class="tj-row tj-row--bottom" :class="{ 'tj-row--single': kosong }">
      <article v-if="!kosong" class="dash-card tj-card" data-section="tren">
        <div class="tj-card-head">
          <h2 class="tj-card-title">Tren Usulan 12 Bulan Terakhir</h2>
          <p class="tj-muted" data-value="rentang">{{ rentang }}</p>
        </div>
        <svg
          class="tj-line"
          :viewBox="`0 0 ${W} ${H}`"
          role="img"
          :aria-label="`Usulan dikirim per bulan, tertinggi ${tren.max}`"
        >
          <defs>
            <linearGradient :id="gradientId" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" class="tj-area-top" />
              <stop offset="100%" class="tj-area-bottom" />
            </linearGradient>
          </defs>
          <line
            v-for="gy in tren.grid"
            :key="gy"
            class="tj-grid"
            :x1="PAD.left"
            :x2="W - PAD.right"
            :y1="gy"
            :y2="gy"
          />
          <line
            class="tj-baseline"
            :x1="PAD.left"
            :x2="W - PAD.right"
            :y1="tren.base"
            :y2="tren.base"
          />
          <path :d="tren.area" :fill="`url(#${gradientId})`" />
          <polyline class="tj-polyline" :points="tren.line" />
          <g v-for="(p, i) in tren.points" :key="p.label">
            <circle
              :cx="p.x"
              :cy="p.y"
              :r="i === tren.puncak ? 5 : 10"
              :class="i === tren.puncak ? 'tj-peak' : 'tj-hit'"
            >
              <title>{{ p.label }}: {{ p.value }} usulan</title>
            </circle>
            <text
              v-if="p.berlabel"
              :x="p.x"
              :y="H - 8"
              :text-anchor="i === 0 ? 'start' : i === tren.points.length - 1 ? 'end' : 'middle'"
              class="tj-axis"
              :class="{
                'tj-axis--peak': i === tren.puncak,
                'tj-axis--extra': i === tren.points.length - 1 && i % 2 === 1 && i !== tren.puncak,
              }"
              :data-peak="i === tren.puncak ? '' : undefined"
            >
              {{ p.bulan }}
            </text>
          </g>
        </svg>
        <table class="sr-only">
          <caption>
            Usulan dikirim per bulan
          </caption>
          <tr v-for="p in tren.points" :key="p.label">
            <th scope="row">{{ p.label }}</th>
            <td>{{ p.value }}</td>
          </tr>
        </table>
      </article>

      <article class="dash-card tj-card" data-section="pengguna">
        <h2 class="tj-card-title">Pengguna</h2>
        <dl class="tj-users">
          <div v-for="role in data.pengguna" :key="role.key" :data-role="role.key">
            <dt>{{ role.label }}</dt>
            <dd>{{ angka.format(role.value) }}</dd>
          </div>
        </dl>
        <RouterLink
          v-if="bolehTambah"
          :to="{ name: 'admin.users', query: { tambah: 'admin_satker' } }"
          class="btn btn--primary btn--block tj-tambah"
          data-action="tambah-admin-provinsi"
        >
          <AppIcon name="user-plus" /> Tambah Admin Provinsi
        </RouterLink>
      </article>
    </div>
  </section>
</template>

<style scoped>
.tj-row--bottom {
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
}
.tj-row--single {
  grid-template-columns: minmax(0, 1fr);
}
.tj-tambah {
  margin-top: var(--sp-5);
}

.tj-attn {
  margin: 0;
  padding: 0;
  list-style: none;
}
.tj-attn li {
  display: flex;
  align-items: center;
  gap: var(--sp-4);
  padding: var(--sp-3) 0;
  border-top: 1px solid var(--c-border);
}
.tj-attn li:first-child {
  padding-top: 0;
  border-top: none;
}
.tj-attn-main {
  flex: 1;
  min-width: 0;
}
.tj-attn-name {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--c-text);
  overflow-wrap: anywhere;
}
.tj-attn-satker {
  font-size: var(--fs-xs);
}
.tj-badge {
  padding: 3px 10px;
  border-radius: var(--r-pill);
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  white-space: nowrap;
}
.tj-badge[data-status='verifikasi'] {
  background: var(--c-danger-bg);
  color: var(--c-danger);
}
.tj-badge[data-status='perbaikan'] {
  background: var(--s-perbaikan-bg);
  color: var(--s-perbaikan);
}
.tj-open {
  min-height: var(--touch);
  padding: 0 var(--sp-1);
}

.tj-line {
  width: 100%;
  height: auto;
}
.tj-grid {
  stroke: var(--c-border);
  stroke-dasharray: 4 4;
}
.tj-baseline {
  stroke: var(--c-border);
}
.tj-area-top {
  stop-color: var(--c-primary);
  stop-opacity: 0.16;
}
.tj-area-bottom {
  stop-color: var(--c-primary);
  stop-opacity: 0;
}
.tj-polyline {
  fill: none;
  stroke: var(--c-primary);
  stroke-width: 2.5;
  stroke-linejoin: round;
  stroke-linecap: round;
}
/* Invisible, for the tooltip of each month */
.tj-hit {
  fill: transparent;
}
.tj-peak {
  fill: var(--c-primary);
  stroke: var(--c-surface);
  stroke-width: 2;
}
.tj-axis {
  font-size: 12px;
  fill: var(--c-text-muted);
}
.tj-axis--peak {
  font-weight: var(--fw-bold);
  fill: var(--c-text);
}

.tj-users {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  margin: 0;
}
.tj-users div {
  display: flex;
  justify-content: space-between;
  gap: var(--sp-3);
  font-size: var(--fs-sm);
}
.tj-users dt {
  color: var(--c-text-muted);
}
.tj-users dd {
  margin: 0;
  font-weight: var(--fw-semibold);
  color: var(--c-text);
  font-variant-numeric: tabular-nums;
}

@media (max-width: 1100px) {
  .tj-row--bottom {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 640px) {
  .tj-attn li {
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-3);
  }
  .tj-attn-main {
    flex-basis: 100%;
  }
  /* The chart scales down to about half: keep the month labels readable */
  .tj-axis {
    font-size: 24px;
  }
  /* The last month sits next to a labelled one */
  .tj-axis--extra {
    display: none;
  }
}
</style>
