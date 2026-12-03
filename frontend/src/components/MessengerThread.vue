<script setup lang="ts">
import type { ThreadData } from '../api/chat';
import { usePageData } from '../api/usePageData';
import AppIcon from './AppIcon.vue';
import ChatConversation from './ChatConversation.vue';
import PageState from './PageState.vue';

/** The open thread of Messenger. Use a key per thread. */
const props = defineProps<{ threadId: string }>();
defineEmits<{ read: [] }>();

const path = `messenger/${props.threadId}`;
const { data, error, load } = usePageData<ThreadData>(path, { notFoundPage: true });
</script>

<template>
  <div>
    <PageState :error="error" :loading="!data" @retry="load" />
    <template v-if="data">
      <div class="active-header" :data-active-thread="data.thread.id">
        <RouterLink
          :to="{ name: 'messenger.index' }"
          class="btn btn--ghost btn--sm messenger-back"
          data-action="kembali"
        >
          <AppIcon name="arrow-left" /><span class="sr-only">Daftar Pesan dari Pegawai</span>
        </RouterLink>
        <span class="tim-avatar" aria-hidden="true">
          {{ [...data.thread.name].slice(0, 2).join('').toUpperCase() }}
        </span>
        <div class="min-w-0">
          <div class="cell-strong">{{ data.thread.name }}</div>
          <div class="cell-sub">NIP {{ data.thread.nip }} · {{ data.thread.roleLabel }}</div>
        </div>
      </div>
      <ChatConversation
        :path="path"
        :initial="data.data"
        empty-text="Belum ada pesan."
        @read="$emit('read')"
      />
    </template>
  </div>
</template>
