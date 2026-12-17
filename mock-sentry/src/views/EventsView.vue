<script setup lang="ts">
import { withBase } from '../api'
import { onMounted } from 'vue'
import EventTable from '../components/EventTable.vue'
import FilterBar from '../components/FilterBar.vue'
import { useEventsStore } from '../stores/events'

const store = useEventsStore()
onMounted(() => store.fetchEvents())
</script>

<template>
  <main class="page">
    <header class="page__header"><h1>事件</h1></header>

    <div class="toolbar">
      <FilterBar v-model="store.filters" :levels="store.levels" :projects="store.projects" />
      <div class="actions">
        <button :disabled="store.loading" @click="store.fetchEvents()">重新整理</button>
        <a class="button" :href="withBase('/api/export/events')" download>匯出 JSON</a>
        <button :disabled="store.loading || !store.events.length" @click="store.clearAll()">清除全部</button>
      </div>
    </div>

    <p v-if="store.error" class="error">{{ store.error }}</p>
    <p v-else-if="!store.events.length" class="muted">尚未收到任何事件。</p>
    <p v-else-if="!store.filtered.length" class="muted">沒有符合條件的事件。</p>
    <template v-else>
      <p class="muted">共 {{ store.filtered.length }} / {{ store.events.length }} 筆</p>
      <EventTable :events="store.filtered" />
    </template>
  </main>
</template>
