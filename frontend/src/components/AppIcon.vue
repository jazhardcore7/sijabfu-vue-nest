<script setup lang="ts">
import { ICONS, type IconName } from './icons';

/** Without a label the icon is decorative; with a label screen readers announce it. */
defineProps<{ name: IconName; label?: string }>();
</script>

<template>
  <!-- eslint-disable vue/no-v-html -- constant paths from icons.ts, never user input -->
  <svg
    class="icon"
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
    focusable="false"
    v-html="ICONS[name]"
  />
</template>
