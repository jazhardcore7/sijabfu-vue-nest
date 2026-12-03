<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import type { InboxData } from '../api/chat';
import { usePageData } from '../api/usePageData';
import { usePolling } from '../api/usePolling';
import AppIcon from '../components/AppIcon.vue';
import EmptyState from '../components/EmptyState.vue';
import MessengerThread from '../components/MessengerThread.vue';
import PageState from '../components/PageState.vue';
import { formatDateTime } from '../layouts/datetime';
import { useChatStore } from '../stores/chat';

/** Shared staff inbox, with the open thread next to it (FR-CHAT-2, FR-CHAT-3). */
const route = useRoute();
const chat = useChatStore();
const { data, error, load } = usePageData<InboxData>('messenger');
usePolling(load);

const threadId = computed(() => String(route.params.threadId ?? ''));
/** The open thread is being read, whatever the last answer said. */
const threads = computed(() =>
  data.value?.data.map((thread) =>
    String(thread.id) === threadId.value ? { ...thread, unread: 0 } : thread,
  ),
);

watch(threads, (list) => {
  if (list) chat.set(list.reduce((sum, { unread }) => sum + unread, 0));
});
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="message" /> Messenger</h1>
      <p class="page-header-desc">
        Daftar pesan dari pegawai untuk berkomunikasi. Inbox dipakai bersama seluruh Tim Pembinaan
        JF.
      </p>
    </div>

    <div class="messenger" :class="{ 'has-active': threadId }">
      <nav class="thread-list" aria-labelledby="thread-list-title">
        <h2 id="thread-list-title" class="thread-list-header">
          <AppIcon name="inbox" /> Daftar Pesan dari Pegawai
        </h2>
        <!-- A failed refresh keeps the list; the next round tries again -->
        <PageState :error="data ? null : error" :loading="!data" @retry="load" />
        <div v-if="threads" id="threadList">
          <RouterLink
            v-for="thread in threads"
            :key="thread.id"
            :to="{ name: 'messenger.index', params: { threadId: thread.id } }"
            class="thread-item"
            :class="{ active: String(thread.id) === threadId }"
            :data-thread="thread.id"
          >
            <div class="thread-top">
              <span class="thread-name">{{ thread.name }}</span>
              <span v-if="thread.unread > 0" class="unread-badge" :data-unread="thread.unread">
                {{ thread.unread }}<span class="sr-only"> pesan belum dibaca</span>
              </span>
            </div>
            <div class="cell-sub thread-level" :data-level="thread.role">
              {{ thread.roleLabel }}
            </div>
            <div class="thread-snippet">{{ thread.snippet }}</div>
            <div class="thread-time">{{ formatDateTime(thread.lastMessageAt) }}</div>
          </RouterLink>
          <div v-if="threads.length === 0" class="thread-empty">Belum ada pesan dari pegawai.</div>
        </div>
      </nav>

      <div class="messenger-main">
        <MessengerThread v-if="threadId" :key="threadId" :thread-id="threadId" @read="load" />
        <div v-else class="card messenger-empty">
          <EmptyState icon="message" title="Pilih pesan dari daftar untuk membuka percakapan." />
        </div>
      </div>
    </div>
  </div>
</template>
