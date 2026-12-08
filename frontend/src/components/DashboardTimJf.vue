<script setup lang="ts">
import { computed, useId } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { TimJfDashboardData } from '../api/dashboard';
import { useAuthStore } from '../stores/auth';
import AppIcon from './AppIcon.vue';
import EmptyState from './EmptyState.vue';

/** Dashboard of Tim Pembinaan JF. The JF filter is in the address and goes to the server. */
const props = defineProps<{ data: TimJfDashboardData }>();

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

function pilihJf(event: Event) {
  const jf = (event.target as HTMLSelectElement).value;
  const query = { ...route.query };
  delete query.jf;
  void router.push({ query: jf ? { ...query, jf } : query });
}

const angka = new Intl.NumberFormat('id-ID');
const ringkasan = computed(() => props.data.ringkasan);
const kosong = computed(() => ringkasan.value.total === 0);

/** Donut of the share that is selesai. */
const R = 52;
const KELILING = 2 * Math.PI * R;
const donutDash = computed(() => `${(ringkasan.value.persenSelesai / 100) * KELILING} ${KELILING}`);

/** Segments of the stacked bar; empty statuses take no room. */
const segmen = computed(() =>
  ringkasan.value.perStatus.map((bar) => ({
    ...bar,
    lebar: ringkasan.value.total === 0 ? 0 : (bar.value / ringkasan.value.total) * 100,
  })),
);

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

    <div class="tj-filter-block" data-section="filter-jf">
      <div class="dash-card tj-filter">
        <label for="tj-jf" class="tj-filter-label">Jabatan Fungsional</label>
        <div class="tj-select">
          <AppIcon name="search" class="tj-select-icon" />
          <select id="tj-jf" class="filter-select" :value="data.jf ?? ''" @change="pilihJf">
            <option value="">Semua JF</option>
            <option v-for="jf in data.jfOptions" :key="jf" :value="jf">{{ jf }}</option>
          </select>
        </div>
        <RouterLink
          :to="{ query: {} }"
          class="tj-link tj-reset"
          data-action="reset-filter"
          :aria-disabled="data.jf === null"
          >Reset Filter</RouterLink
        >
      </div>
      <p class="tj-note">Seluruh data di bawah mengikuti JF yang dipilih.</p>
    </div>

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
      <article class="dash-card tj-card tj-ringkasan" data-section="ringkasan">
        <div class="tj-donut-wrap">
          <svg
            class="tj-donut"
            viewBox="0 0 128 128"
            role="img"
            :aria-label="`${ringkasan.persenSelesai}% usulan selesai`"
          >
            <circle class="tj-donut-track" cx="64" cy="64" :r="R" />
            <circle
              class="tj-donut-value"
              cx="64"
              cy="64"
              :r="R"
              :stroke-dasharray="donutDash"
              transform="rotate(-90 64 64)"
            />
            <text x="64" y="72" text-anchor="middle" class="tj-donut-text">
              {{ ringkasan.persenSelesai }}%
            </text>
          </svg>
          <div>
            <p class="tj-label">Usulan selesai</p>
            <p class="tj-big" data-value="selesai">{{ angka.format(ringkasan.selesai) }}</p>
            <p class="tj-muted">
              {{ angka.format(ringkasan.selesai) }} dari {{ angka.format(ringkasan.total) }} usulan
            </p>
          </div>
        </div>

        <div class="tj-alur" data-section="alur-usulan">
          <div class="tj-card-head">
            <h2 class="tj-card-title">Alur Usulan</h2>
            <p class="tj-muted" data-value="total">
              Total: {{ angka.format(ringkasan.total) }} usulan
            </p>
          </div>
          <div
            class="tj-stack"
            role="img"
            :aria-label="segmen.map((s) => `${s.label} ${s.value}`).join(', ')"
          >
            <span
              v-for="s in segmen"
              v-show="s.value > 0"
              :key="s.key"
              class="tj-stack-seg"
              :style="{ width: `${s.lebar}%`, background: `var(--s-${s.key}-bar)` }"
              :title="`${s.label}: ${s.value}`"
            ></span>
          </div>
          <ul class="tj-legend">
            <li v-for="s in segmen" :key="s.key" :data-status="s.key">
              <span class="tj-dot" :style="{ background: `var(--s-${s.key}-bar)` }"></span>
              <span class="tj-legend-label">{{ s.label }}</span>
              <strong>{{ angka.format(s.value) }}</strong>
            </li>
          </ul>
        </div>
      </article>

      <div class="tj-row tj-row--mid">
        <article class="dash-card tj-card" data-section="tracking">
          <div class="tj-card-head">
            <h2 class="tj-card-title">Tracking Progress Usulan</h2>
            <p class="tj-muted">{{ data.tracking.length }} pengusul utama</p>
          </div>
          <ul class="tj-track">
            <li v-for="row in data.tracking" :key="row.satker">
              <div class="tj-track-top">
                <span class="tj-track-name">{{ row.satker }}</span>
                <span class="tj-muted tj-nowrap">
                  {{ angka.format(row.selesai) }} dari {{ angka.format(row.total) }} ·
                  {{ row.persen }}%
                </span>
              </div>
              <div
                class="tj-progress"
                role="progressbar"
                :aria-valuenow="row.persen"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-label="`Progress ${row.satker}`"
              >
                <span :style="{ width: `${row.persen}%` }"></span>
              </div>
            </li>
          </ul>
        </article>

        <article class="dash-card tj-card" data-section="perlu-perhatian">
          <div class="tj-card-head">
            <h2 class="tj-card-title">Perlu Perhatian</h2>
            <p class="tj-muted tj-head-right">
              <span data-value="tertunda"
                >{{ angka.format(data.perluPerhatian.total) }} usulan tertunda</span
              >
              <span aria-hidden="true">·</span>
              <RouterLink
                :to="{ name: 'verifikasi.index' }"
                class="tj-link"
                data-action="lihat-semua"
                >Lihat semua</RouterLink
              >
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
      </article>
    </div>
  </section>
</template>

<style scoped>
.tj {
  display: flex;
  flex-direction: column;
  gap: var(--sp-6);
  max-width: 1240px;
  padding-top: var(--sp-6);
  padding-bottom: var(--sp-8);
}
.tj-eyebrow {
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--c-text-muted);
}
.tj-name {
  margin: var(--sp-1) 0;
  font-size: var(--fs-2xl);
  font-weight: var(--fw-bold);
  line-height: var(--lh-tight);
  color: var(--c-text);
  overflow-wrap: anywhere;
}
.tj-tagline {
  font-size: var(--fs-base);
  color: var(--c-text-muted);
}

/* Filter: label, select with a search icon, reset at the far end; the note below the card */
.tj-filter-block {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}
.tj-filter {
  display: flex;
  align-items: center;
  gap: var(--sp-3) var(--sp-4);
  flex-wrap: wrap;
  padding: var(--sp-3) var(--sp-5);
}
.tj-filter-label {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--c-text-2);
}
.tj-select {
  position: relative;
  flex: 0 1 360px;
  min-width: 0;
}
.tj-select-icon {
  position: absolute;
  top: 50%;
  left: var(--sp-3);
  width: 16px;
  height: 16px;
  transform: translateY(-50%);
  color: var(--c-text-faint);
  pointer-events: none;
}
.tj-select .filter-select {
  width: 100%;
  padding-left: 36px;
  background-color: var(--c-surface-2);
}
.tj-reset {
  margin-left: auto;
}
.tj-note {
  font-size: var(--fs-xs);
  color: var(--c-text-muted);
}

.tj-link {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--c-link);
  text-decoration: none;
}
.tj-link:hover {
  text-decoration: underline;
}
.tj-link[aria-disabled='true'] {
  color: var(--c-text-faint);
  pointer-events: none;
}
.tj-muted {
  font-size: var(--fs-sm);
  color: var(--c-text-muted);
}
.tj-nowrap {
  white-space: nowrap;
}
.tj-legend,
.tj-track,
.tj-attn {
  margin: 0;
  padding: 0;
  list-style: none;
}

.tj-row {
  display: grid;
  gap: var(--sp-6);
}
.tj-row--mid {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}
.tj-row--bottom {
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
}
.tj-row--single {
  grid-template-columns: minmax(0, 1fr);
}
.tj-card {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  padding: var(--sp-6);
}
.tj-card-title {
  font-size: var(--fs-md);
  font-weight: var(--fw-semibold);
  color: var(--c-text);
}
.tj-card-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--sp-3);
  flex-wrap: wrap;
}
.tj-head-right {
  display: inline-flex;
  align-items: baseline;
  gap: var(--sp-2);
}
.tj-label {
  font-size: var(--fs-sm);
  color: var(--c-text-muted);
}
.tj-big {
  font-size: 40px;
  font-weight: var(--fw-bold);
  line-height: 1.1;
  color: var(--c-text);
  font-variant-numeric: tabular-nums;
}

/* Summary: donut, a divider, then the flow */
.tj-ringkasan {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--sp-6);
  align-items: center;
}
.tj-donut-wrap {
  display: flex;
  align-items: center;
  gap: var(--sp-5);
  padding-right: var(--sp-6);
  border-right: 1px solid var(--c-border);
}
.tj-donut {
  width: 112px;
  height: 112px;
  flex-shrink: 0;
}
.tj-donut circle {
  fill: none;
  stroke-width: 12;
}
.tj-donut-track {
  stroke: var(--c-surface-3);
}
.tj-donut-value {
  stroke: var(--c-primary);
  stroke-linecap: round;
}
.tj-donut-text {
  font-size: 24px;
  font-weight: var(--fw-semibold);
  fill: var(--c-text);
}
.tj-alur {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  min-width: 0;
}
.tj-stack {
  display: flex;
  height: 14px;
  overflow: hidden;
  border-radius: var(--r-pill);
  background: var(--c-surface-3);
}
.tj-legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2) var(--sp-6);
  font-size: var(--fs-sm);
  color: var(--c-text-2);
}
.tj-legend li {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
}
.tj-legend strong {
  color: var(--c-text);
  font-variant-numeric: tabular-nums;
}
.tj-dot {
  width: 10px;
  height: 10px;
  flex-shrink: 0;
  border-radius: 50%;
}

.tj-track {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}
.tj-track-top {
  display: flex;
  justify-content: space-between;
  gap: var(--sp-3);
  margin-bottom: var(--sp-2);
}
.tj-track-name {
  min-width: 0;
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--c-text);
  overflow-wrap: anywhere;
}
.tj-progress {
  height: 8px;
  overflow: hidden;
  border-radius: var(--r-pill);
  background: var(--c-surface-3);
}
.tj-progress span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--c-primary);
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
  .tj-row--mid,
  .tj-row--bottom {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 760px) {
  .tj-ringkasan {
    grid-template-columns: minmax(0, 1fr);
  }
  .tj-donut-wrap {
    padding: 0 0 var(--sp-5);
    border-right: none;
    border-bottom: 1px solid var(--c-border);
  }
}
@media (max-width: 640px) {
  .tj {
    gap: var(--sp-4);
  }
  .tj-card {
    padding: var(--sp-4);
  }
  .tj-name {
    font-size: var(--fs-xl);
  }
  .tj-filter {
    padding: var(--sp-4);
  }
  .tj-select {
    flex-basis: 100%;
  }
  .tj-reset {
    margin-left: 0;
  }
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
