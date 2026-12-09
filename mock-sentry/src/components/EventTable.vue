<script setup lang="ts">
import { formatDate } from '../api'
import type { EventSummary } from '../stores/events'

defineProps<{ events: EventSummary[] }>()
</script>

<template>
  <table class="data-table">
    <thead>
      <tr><th>時間</th><th>等級</th><th>標題</th><th>專案</th><th>Replay</th><th>Breadcrumbs</th></tr>
    </thead>
    <tbody>
      <tr v-for="e in events" :key="e.id">
        <td>{{ formatDate(e.timestamp) }}</td>
        <td><span :class="['level', `level--${e.level}`]">{{ e.level }}</span></td>
        <td><RouterLink :to="{ name: 'event', params: { id: e.id } }">{{ e.title }}</RouterLink></td>
        <td>{{ e.projectId }}</td>
        <td>
          <RouterLink v-if="e.replayId" :to="{ name: 'replay', params: { id: e.replayId } }" title="觀看 Session Replay">
            ▶ 觀看
          </RouterLink>
          <span v-else class="muted">—</span>
        </td>
        <td>{{ e.breadcrumbCount }}</td>
      </tr>
    </tbody>
  </table>
</template>
