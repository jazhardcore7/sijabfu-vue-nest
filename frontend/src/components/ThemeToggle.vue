<script setup lang="ts">
import AppIcon from './AppIcon.vue';

/** FR-DASH-6. The theme is first applied by the inline script in index.html, before first paint. */
function toggleTheme() {
  const root = document.documentElement;
  const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  root.setAttribute('data-theme', next);
  try {
    localStorage.setItem('sijabfu-theme', next);
  } catch {
    // Storage blocked: the choice lasts until the page is reloaded
  }
}
</script>

<template>
  <button
    type="button"
    class="theme-toggle"
    data-layout="theme-toggle"
    title="Ganti tema"
    aria-label="Ganti tema dark/light"
    @click="toggleTheme"
  >
    <span class="icon-light"><AppIcon name="moon" /></span>
    <span class="icon-dark"><AppIcon name="sun" /></span>
  </button>
</template>
