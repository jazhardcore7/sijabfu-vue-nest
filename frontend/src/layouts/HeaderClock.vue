<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AppIcon from '../components/AppIcon.vue';
import { headerDatetime } from './datetime';

const text = ref(headerDatetime(new Date()));
let timer: ReturnType<typeof setInterval>;

onMounted(() => {
  timer = setInterval(() => (text.value = headerDatetime(new Date())), 60_000);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<template>
  <div class="datetime-badge">
    <AppIcon name="calendar" />
    <span>{{ text }}</span>
  </div>
</template>
