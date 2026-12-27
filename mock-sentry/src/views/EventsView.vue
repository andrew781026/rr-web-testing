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
    <header class="page__title">
      <h1>事件</h1>
      <p class="page__intro">收到的每一筆事件，新的在上面。點標題會開啟它所屬的 Issue。</p>
    </header>

    <div class="toolbar">
      <FilterBar v-model="store.filters" :levels="store.levels" :projects="store.projects" />
      <div class="actions">
        <button :disabled="store.loading" @click="store.fetchEvents()">重新整理</button>
        <a class="button" :href="withBase('/api/export/events')" download>匯出 JSON</a>
      </div>
    </div>

    <p v-if="store.error" class="error">{{ store.error }}</p>
    <p v-else-if="!store.events.length" class="empty">尚未收到任何事件。</p>
    <p v-else-if="!store.filtered.length" class="empty">沒有符合條件的事件。</p>
    <section v-else class="panel">
      <div class="panel__head"><span>共 {{ store.filtered.length }} / {{ store.events.length }} 筆</span></div>
      <div class="table-wrap"><EventTable :events="store.filtered" /></div>
    </section>
  </main>
</template>
