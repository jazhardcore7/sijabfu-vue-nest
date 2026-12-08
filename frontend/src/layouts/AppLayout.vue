<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ApiError } from '../api/http';
import AppIcon from '../components/AppIcon.vue';
import ThemeToggle from '../components/ThemeToggle.vue';
import { useAuthStore } from '../stores/auth';
import { useChatStore } from '../stores/chat';
import { useFlashStore } from '../stores/flash';
import { useNotificationsStore } from '../stores/notifications';
import HeaderClock from './HeaderClock.vue';
import { menuFor } from './menus';
import NotificationBell from './NotificationBell.vue';

const auth = useAuthStore();
const chat = useChatStore();
const flash = useFlashStore();
const notifications = useNotificationsStore();
const route = useRoute();
const router = useRouter();

const items = computed(() => (auth.user ? menuFor(auth.user) : []));
const CHAT_ROUTES = ['chat.index', 'messenger.index'];
const sidebarOpen = ref(false);
const loggingOut = ref(false);

/** Satker and Messenger items also stay active on their detail pages, as in the Laravel app. */
function isActive(name: string): boolean {
  const current = String(route.name);
  if (!name.startsWith('satker.') && name !== 'messenger.index') return current === name;
  return current.startsWith(name.slice(0, name.lastIndexOf('.') + 1));
}

function openDropdowns() {
  return document.querySelectorAll<HTMLDetailsElement>('details.nav-dropdown[open]');
}

/** Esc closes the open navbar menu and returns the focus to its button, or closes the drawer. */
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return;
  const dropdown = openDropdowns()[0];
  if (dropdown) {
    dropdown.open = false;
    dropdown.querySelector('summary')?.focus();
  } else {
    sidebarOpen.value = false;
  }
}

/** A click outside closes a navbar menu; opening one closes the other. */
function onClick(event: MouseEvent) {
  openDropdowns().forEach((dropdown) => {
    if (!dropdown.contains(event.target as Node)) dropdown.open = false;
  });
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown);
  document.addEventListener('click', onClick);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  document.removeEventListener('click', onClick);
});
watch(
  () => route.fullPath,
  () => {
    sidebarOpen.value = false;
    openDropdowns().forEach((dropdown) => (dropdown.open = false));
  },
);

/** PRD 3.3: the badge is as new as the page. Super Admin has no chat menu. */
function refreshUnread() {
  if (items.value.some((item) => CHAT_ROUTES.includes(item.route))) void chat.refresh();
}
// Not those of the previous user
chat.set(0);
notifications.clear();
watch(
  () => route.path,
  () => {
    refreshUnread();
    void notifications.refresh();
  },
  { immediate: true },
);

/** Short names in the header badge only; roleLabel stays elsewhere. */
const SHORT_BADGE: Partial<Record<string, string>> = {
  tim_jf: 'Admin JF',
  admin_satker: 'Admin Provinsi',
};
const badgeLabel = computed(() =>
  auth.user ? (SHORT_BADGE[auth.user.role] ?? auth.user.roleLabel) : '',
);

/** These dashboards have sections over the full width. */
const flush = computed(() => route.name === 'dashboard');

async function logout() {
  if (loggingOut.value) return;
  loggingOut.value = true;
  try {
    flash.show('info', await auth.logout());
    await router.push({ name: 'login' });
  } catch (error) {
    // A 401 was already handled: the session is gone
    if (!(error instanceof ApiError) || error.status !== 401) {
      window.alert(error instanceof Error ? error.message : String(error));
    }
  } finally {
    loggingOut.value = false;
  }
}
</script>

<template>
  <div v-if="auth.user" class="layout-wrapper">
    <div
      class="sidebar-overlay"
      :class="{ active: sidebarOpen }"
      @click="sidebarOpen = false"
    ></div>

    <aside id="sidebar" class="sidebar" :class="{ open: sidebarOpen }" aria-label="Menu utama">
      <div class="sidebar-header">
        <div class="sidebar-logo-wrapper">
          <div class="sidebar-logo-icon" aria-hidden="true">BPS</div>
          <div>
            <div class="sidebar-title">SIGMA JF</div>
            <div class="sidebar-subtitle">BPS Republik Indonesia</div>
          </div>
        </div>
        <RouterLink :to="{ name: 'dashboard' }" class="sidebar-back-btn">
          <AppIcon name="arrow-left" />
          Kembali ke Beranda
        </RouterLink>
      </div>

      <nav class="sidebar-nav" :data-role="auth.user.role">
        <div class="sidebar-nav-label">Menu Utama</div>
        <RouterLink
          v-for="item in items"
          :key="item.route"
          :to="{ name: item.route }"
          class="sidebar-nav-item"
          :class="{ active: isActive(item.route) }"
          :data-menu-route="item.route"
        >
          <div class="nav-icon"><AppIcon :name="item.icon" /></div>
          {{ item.label }}
          <span
            v-if="CHAT_ROUTES.includes(item.route) && chat.unread > 0"
            class="sidebar-unread"
            :data-chat-unread="chat.unread"
          >
            {{ chat.unread }}<span class="sr-only"> pesan belum dibaca</span>
          </span>
        </RouterLink>
      </nav>

      <div class="sidebar-footer">
        <div class="sidebar-footer-text">Tim Pembinaan JF BPS RI · © 2026 BPS RI</div>
      </div>
    </aside>

    <div class="main-content">
      <header class="top-header" data-layout="navbar">
        <div class="top-header-left">
          <button
            type="button"
            class="mobile-menu-btn"
            aria-controls="sidebar"
            :aria-expanded="sidebarOpen"
            aria-label="Buka menu"
            @click="sidebarOpen = !sidebarOpen"
          >
            <AppIcon name="menu" />
          </button>
          <nav class="top-header-breadcrumb" aria-label="Breadcrumb">
            <RouterLink :to="{ name: 'dashboard' }" class="breadcrumb-home">
              <AppIcon name="home" /> Beranda
            </RouterLink>
            <span class="breadcrumb-sep" aria-hidden="true"><AppIcon name="chevron-right" /></span>
            <span class="breadcrumb-current" aria-current="page">
              {{ route.meta.breadcrumb ?? 'Halaman' }}
            </span>
          </nav>
        </div>

        <div class="top-header-right navbar-actions">
          <HeaderClock />
          <NotificationBell />
          <ThemeToggle />

          <details class="nav-dropdown" data-layout="profile-menu">
            <summary class="profile-btn" :aria-label="`Profil ${auth.user.name}`">
              <span class="profile-avatar"><AppIcon name="user" /></span>
              <span class="profile-name">{{ auth.user.name }}</span>
              <span class="level-badge" :data-level="auth.user.role">{{ badgeLabel }}</span>
            </summary>
            <div class="nav-dropdown-panel">
              <div class="profile-panel-name">{{ auth.user.name }}</div>
              <div class="profile-panel-meta">
                NIP {{ auth.user.nip }}<br />
                Tingkatan: {{ auth.user.roleLabel }}
              </div>
              <form data-layout="logout" @submit.prevent="logout">
                <button type="submit" class="btn-logout-nav" :disabled="loggingOut">
                  <AppIcon name="log-out" /> Logout
                </button>
              </form>
            </div>
          </details>
        </div>
      </header>

      <main id="main" class="page-content" :class="{ 'page-content--flush': flush }">
        <RouterView />
      </main>
    </div>
  </div>
</template>

<style scoped>
/* The long Admin Satker label must not squeeze the menu button; the profile menu shows it in full */
.mobile-menu-btn {
  flex-shrink: 0;
}
@media (max-width: 640px) {
  .level-badge[data-level='admin_satker'] {
    display: inline-block;
    max-width: 104px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
