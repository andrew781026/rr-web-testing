<script setup lang="ts">
import { watch } from 'vue'
import { useEventsStore } from '../stores/events'
import BreadcrumbList from '../components/BreadcrumbList.vue'

const props = defineProps<{ id: string }>()
const store = useEventsStore()

watch(() => props.id, (id) => store.fetchEvent(id), { immediate: true })
</script>

<template>
  <main class="page">
    <RouterLink to="/">← 返回事件列表</RouterLink>

    <p v-if="store.error" class="error">{{ store.error }}</p>
    <p v-else-if="!store.current" class="muted">載入中…</p>

    <template v-else>
      <header class="page__header">
        <h1>{{ store.current.title }}</h1>
        <span :class="['level', `level--${store.current.level}`]">{{ store.current.level }}</span>
      </header>
      <dl class="meta">
        <dt>Event ID</dt><dd><code>{{ store.current.id }}</code></dd>
        <dt>時間</dt><dd>{{ new Date(store.current.timestamp).toLocaleString() }}</dd>
        <dt v-if="store.current.url">URL</dt><dd v-if="store.current.url">{{ store.current.url }}</dd>
        <dt v-if="store.current.platform">Platform</dt><dd v-if="store.current.platform">{{ store.current.platform }}</dd>
      </dl>

      <h2>Breadcrumbs（{{ store.current.breadcrumbs.length }}）</h2>
      <BreadcrumbList :breadcrumbs="store.current.breadcrumbs" />

      <details>
        <summary>原始事件 JSON</summary>
        <pre>{{ JSON.stringify(store.current.raw, null, 2) }}</pre>
      </details>
    </template>
  </main>
</template>
