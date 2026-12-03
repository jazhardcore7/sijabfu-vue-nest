<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef } from 'vue';
import type { ChatData, ChatMessage } from '../api/chat';
import { apiGet, apiPost } from '../api/http';
import { usePolling } from '../api/usePolling';
import { formatDateTime } from '../layouts/datetime';
import AppIcon from './AppIcon.vue';

/** One conversation, for Chat Box and Messenger. Use a key per thread (FR-CHAT-1, FR-CHAT-4). */
const props = defineProps<{
  /** API path to read from and to send to. */
  path: string;
  initial: ChatMessage[];
  emptyText: string;
}>();
/** The server marked messages as read. */
const emit = defineEmits<{ read: [] }>();

const MAX_LENGTH = 2000;

const messages = ref([...props.initial]);
const text = ref('');
const error = ref<string | null>(null);
const sending = ref(false);
const log = useTemplateRef('log');

/**
 * Last message the server gave when asked. A sent message does not count: one from the other side
 * with a lower id may not have arrived yet.
 */
let fetched = props.initial.at(-1)?.id ?? 0;

function toEnd() {
  if (log.value) log.value.scrollTop = log.value.scrollHeight;
}

async function add(added: ChatMessage[], follow = false) {
  const known = new Set(messages.value.map(({ id }) => id));
  const fresh = added.filter(({ id }) => !known.has(id));
  if (fresh.length === 0) return;
  // Someone who reads older messages stays there
  const { scrollHeight = 0, scrollTop = 0, clientHeight = 0 } = log.value ?? {};
  const atEnd = scrollHeight - scrollTop - clientHeight < 40;
  messages.value = [...messages.value, ...fresh].sort((a, b) => a.id - b.id);
  await nextTick();
  if (follow || atEnd) toEnd();
}

usePolling(async () => {
  try {
    const { data } = await apiGet<ChatData>(`${props.path}?after=${fetched}`);
    if (data.length === 0) return;
    fetched = data[data.length - 1].id;
    await add(data);
    emit('read');
  } catch {
    // The next round tries again
  }
});

async function send() {
  if (sending.value) return;
  const body = text.value.trim();
  error.value = body ? null : 'Pesan tidak boleh kosong.';
  if (!body) return;
  sending.value = true;
  try {
    const { data } = await apiPost<{ data: ChatMessage }>(props.path, { body });
    text.value = '';
    await add([data], true);
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : String(reason);
  } finally {
    sending.value = false;
  }
}

onMounted(() => {
  toEnd();
  emit('read');
});
</script>

<template>
  <div class="chat-box" data-section="chat-box">
    <div
      ref="log"
      class="chat-messages"
      role="log"
      aria-live="polite"
      aria-label="Pesan"
      tabindex="0"
    >
      <div
        v-for="message in messages"
        :key="message.id"
        class="chat-msg"
        :class="message.mine ? 'mine' : 'theirs'"
        :data-message-id="message.id"
      >
        <div class="chat-meta">
          {{ message.sender }} · {{ message.senderRole }} · {{ formatDateTime(message.createdAt) }}
        </div>
        <!-- pre-wrap: no line break inside the element -->
        <div class="chat-body">{{ message.body }}</div>
      </div>
      <div v-if="messages.length === 0" class="chat-empty">{{ emptyText }}</div>
    </div>
    <div id="chat-error" class="chat-error" role="alert" :hidden="!error">{{ error }}</div>
    <form class="chat-form" data-form="chat" @submit.prevent="send">
      <label for="chat-input" class="sr-only">Tulis pesan</label>
      <textarea
        id="chat-input"
        v-model="text"
        class="chat-input"
        aria-describedby="chat-error chat-counter"
        :aria-invalid="error ? true : undefined"
        :maxlength="MAX_LENGTH"
        placeholder="Tulis pesan..."
        required
      ></textarea>
      <!-- Not disabled while sending: that would take the keyboard focus away -->
      <button
        type="submit"
        class="btn btn--primary chat-send"
        :aria-busy="sending"
        :aria-disabled="sending"
      >
        <AppIcon name="send" /> Kirim
      </button>
    </form>
    <div id="chat-counter" class="chat-counter">{{ text.length }}/{{ MAX_LENGTH }}</div>
  </div>
</template>
