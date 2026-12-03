<script setup lang="ts">
import { useId, useTemplateRef, watch } from 'vue';

/** Native <dialog>: it keeps the focus inside, Esc closes it, and the focus returns to the opener. */
defineProps<{ title: string }>();
const open = defineModel<boolean>('open', { required: true });

const dialog = useTemplateRef('dialog');
const titleId = useId();

watch(open, (isOpen) => (isOpen ? dialog.value?.showModal() : dialog.value?.close()));
</script>

<template>
  <dialog ref="dialog" class="modal" :aria-labelledby="titleId" @close="open = false">
    <div :id="titleId" class="modal-header">{{ title }}</div>
    <div class="modal-body"><slot /></div>
    <div class="modal-footer"><slot name="footer" /></div>
  </dialog>
</template>

<style scoped>
/* Centred, also as a child of .stack, which sets a top margin */
.modal {
  margin: auto;
}
</style>
