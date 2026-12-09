<script setup lang="ts">
import { watch } from 'vue'
import { formatDate } from '../api'
import { useEventsStore } from '../stores/events'
import BreadcrumbList from '../components/BreadcrumbList.vue'
import StackTrace from '../components/StackTrace.vue'

const props = defineProps<{ id: string }>()
const store = useEventsStore()

watch(() => props.id, (id) => store.fetchEvent(id), { immediate: true })
</script>

<template>
  <main class="page">
    <RouterLink to="/events">← 返回事件列表</RouterLink>

    <p v-if="store.error" class="error">{{ store.error }}</p>
    <p v-else-if="!store.current" class="muted">載入中…</p>

    <template v-else>
      <header class="page__header">
        <h1>{{ store.current.title }}</h1>
        <span :class="['level', `level--${store.current.level}`]">{{ store.current.level }}</span>
      </header>
      <dl class="meta">
        <dt>Event ID</dt><dd><code>{{ store.current.id }}</code></dd>
        <dt>Issue</dt>
        <dd><RouterLink :to="{ name: 'issue', params: { id: store.current.issueId } }">查看同類事件</RouterLink></dd>
        <dt>時間</dt><dd>{{ formatDate(store.current.timestamp) }}</dd>
        <dt>專案</dt><dd>{{ store.current.projectId }}</dd>
        <template v-if="store.current.environment"><dt>Environment</dt><dd>{{ store.current.environment }}</dd></template>
        <template v-if="store.current.url"><dt>URL</dt><dd>{{ store.current.url }}</dd></template>
        <template v-if="store.current.platform"><dt>Platform</dt><dd>{{ store.current.platform }}</dd></template>
        <template v-if="store.current.replayId">
          <dt>Session Replay</dt>
          <dd>
            <RouterLink v-if="store.current.replayAvailable" :to="{ name: 'replay', params: { id: store.current.replayId } }">
              ▶ 觀看出錯前的操作
            </RouterLink>
            <span v-else class="muted">replay 尚未上傳（SDK 約每 5 秒送出一段）</span>
          </dd>
        </template>
      </dl>

      <template v-if="store.current.exceptions.length">
        <h2>Stack Trace</h2>
        <StackTrace v-for="(ex, i) in store.current.exceptions" :key="i" :exception="ex" />
      </template>

      <h2>Breadcrumbs（{{ store.current.breadcrumbs.length }}）</h2>
      <BreadcrumbList :breadcrumbs="store.current.breadcrumbs" />

      <details>
        <summary>原始事件 JSON</summary>
        <pre>{{ JSON.stringify(store.current.raw, null, 2) }}</pre>
      </details>
    </template>
  </main>
</template>
