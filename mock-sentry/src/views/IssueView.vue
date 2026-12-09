<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { formatDate } from '../api'
import EventTable from '../components/EventTable.vue'
import { useIssuesStore } from '../stores/issues'

const props = defineProps<{ id: string }>()
const store = useIssuesStore()

watch(() => props.id, (id) => store.fetchIssue(id), { immediate: true })
// stop live updates from refreshing an issue nobody is looking at
onBeforeUnmount(() => (store.current = null))
</script>

<template>
  <main class="page">
    <RouterLink to="/issues">← 返回 Issues</RouterLink>

    <p v-if="store.error" class="error">{{ store.error }}</p>
    <p v-else-if="!store.current" class="muted">載入中…</p>

    <template v-else>
      <header class="page__header">
        <h1>{{ store.current.title }}</h1>
        <span :class="['level', `level--${store.current.level}`]">{{ store.current.level }}</span>
      </header>
      <dl class="meta">
        <dt>發生次數</dt><dd><strong>{{ store.current.count }}</strong></dd>
        <dt>首次發生</dt><dd>{{ formatDate(store.current.firstSeen) }}</dd>
        <dt>最後發生</dt><dd>{{ formatDate(store.current.lastSeen) }}</dd>
        <dt>專案</dt><dd>{{ store.current.projectId }}</dd>
      </dl>
      <h2>事件（{{ store.current.events.length }}）</h2>
      <EventTable :events="store.current.events" />
    </template>
  </main>
</template>
