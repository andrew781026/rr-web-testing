<script setup lang="ts">
import { onMounted } from 'vue'
import { useEventsStore } from '../stores/events'
import { useHealthStore } from '../stores/health'

const health = useHealthStore()
const store = useEventsStore()

onMounted(() => {
  health.check()
  store.fetchEvents()
})
</script>

<template>
  <main class="page">
    <header class="page__header">
      <h1>mock-sentry 事件</h1>
      <span class="muted">API: {{ health.status }}</span>
    </header>

    <div class="actions">
      <button :disabled="store.loading" @click="store.fetchEvents()">重新整理</button>
      <button :disabled="store.loading || !store.events.length" @click="store.clearEvents()">清除全部</button>
    </div>

    <p v-if="store.error" class="error">{{ store.error }}</p>
    <p v-else-if="!store.events.length" class="muted">尚未收到任何事件。</p>

    <table v-else class="events">
      <thead>
        <tr><th>時間</th><th>等級</th><th>標題</th><th>Breadcrumbs</th></tr>
      </thead>
      <tbody>
        <tr v-for="e in store.events" :key="e.id">
          <td>{{ new Date(e.timestamp).toLocaleString() }}</td>
          <td><span :class="['level', `level--${e.level}`]">{{ e.level }}</span></td>
          <td><RouterLink :to="{ name: 'event', params: { id: e.id } }">{{ e.title }}</RouterLink></td>
          <td>{{ e.breadcrumbCount }}</td>
        </tr>
      </tbody>
    </table>
  </main>
</template>
