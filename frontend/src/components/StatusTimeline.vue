<script setup lang="ts">
import type { TrackerData } from '../api/usulan';
import { formatDateTime } from '../layouts/datetime';

/** Status changes with the role of the actor, not the name. */
defineProps<{ logs: TrackerData['logs']; emptyText: string }>();
</script>

<template>
  <div v-if="logs.length === 0" class="card-body dash-muted">{{ emptyText }}</div>
  <ul v-else class="timeline" data-section="timeline">
    <li v-for="log in logs" :key="log.id" :data-log-to="log.toStatus">
      <div class="timeline-date">{{ formatDateTime(log.createdAt) }}</div>
      <div>
        <div class="timeline-main">
          {{ log.from ?? 'Dikirim' }} → <strong>{{ log.to }}</strong>
        </div>
        <div class="timeline-actor">oleh {{ log.actorRole }}</div>
        <div v-if="log.catatan" class="timeline-note">{{ log.catatan }}</div>
      </div>
    </li>
  </ul>
</template>
