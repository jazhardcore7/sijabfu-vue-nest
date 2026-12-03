<script setup lang="ts">
import { fileUrl } from '../api/usulan';
import AppIcon from './AppIcon.vue';

/** Preview in a new tab and download of one stored file (FR-PS-6, FR-REG-1). */
defineProps<{
  type: 'berkas' | 'surat' | 'sertifikat' | 'regulasi';
  id: number;
  /** Name of the document, for screen readers. */
  label: string;
  primary?: boolean;
}>();
</script>

<template>
  <a
    class="btn btn--secondary btn--sm"
    :href="fileUrl(type, id, 'preview')"
    target="_blank"
    rel="noopener"
    :aria-label="`Preview ${label}`"
    :data-action="`preview-${type}`"
  >
    <AppIcon name="eye" /> Preview
  </a>
  <a
    class="btn btn--sm"
    :class="primary ? 'btn--primary' : 'btn--secondary'"
    :href="fileUrl(type, id, 'download')"
    :aria-label="`Unduh ${label}`"
    :data-action="`download-${type}`"
  >
    <AppIcon name="download" /> Unduh
  </a>
</template>
