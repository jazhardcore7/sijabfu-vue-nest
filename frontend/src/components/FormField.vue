<script setup lang="ts">
/** Label, control (slot) and error. The control gets the `aria` attributes of the slot. */
defineProps<{ id: string; label: string; required?: boolean; error?: string }>();
</script>

<template>
  <div class="field" :class="{ 'has-error': error }">
    <label class="field-label" :for="id">
      {{ label }}<span v-if="required" class="field-required" aria-hidden="true">*</span>
    </label>
    <slot :aria="error ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {}" />
    <div v-if="error" :id="`${id}-error`" class="field-error">{{ error }}</div>
  </div>
</template>
