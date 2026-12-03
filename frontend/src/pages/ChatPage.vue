<script setup lang="ts">
import type { ChatData } from '../api/chat';
import { usePageData } from '../api/usePageData';
import AppIcon from '../components/AppIcon.vue';
import ChatConversation from '../components/ChatConversation.vue';
import PageState from '../components/PageState.vue';
import { useChatStore } from '../stores/chat';

/** The own thread of a pegawai or Admin Satker (FR-CHAT-1, FR-SATKER-17). */
const chat = useChatStore();
const { data, error, load } = usePageData<ChatData>('chat');
</script>

<template>
  <div>
    <div class="page-header">
      <h1 class="page-header-title"><AppIcon name="message" /> Chat Box</h1>
      <p class="page-header-desc">
        Komunikasi 2 arah dengan Tim Pembinaan JF. Pesan baru dimuat otomatis setiap 5 detik.
      </p>
    </div>

    <div class="chat-page">
      <PageState :error="error" :loading="!data" @retry="load" />
      <ChatConversation
        v-if="data"
        path="chat"
        :initial="data.data"
        empty-text="Belum ada pesan. Tulis pertanyaan Anda untuk Tim Pembinaan JF."
        @read="chat.refresh()"
      />
    </div>
  </div>
</template>
