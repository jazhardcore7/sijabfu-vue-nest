<script setup lang="ts">
import { useRouter } from 'vue-router';
import { intendedPath } from '../router/intended';
import { useNotificationsStore, type NotificationItem } from '../stores/notifications';

/** Opens a notification: marks it read, then goes to its page (FR-NOT-1). */
const props = defineProps<{ item: NotificationItem }>();
const emit = defineEmits<{ opened: [] }>();

const store = useNotificationsStore();
const router = useRouter();

let opening = false;
async function open() {
  if (opening) return;
  opening = true;
  let url = props.item.url;
  try {
    url = await store.open(props.item.id);
  } catch {
    // Not marked, but the page still opens; the router handles a lost session
  }
  emit('opened');
  await router.push(intendedPath(url));
  void store.refresh();
  opening = false;
}
</script>

<template>
  <a :href="intendedPath(item.url)" :data-notification="item.id" @click.prevent="open"><slot /></a>
</template>
