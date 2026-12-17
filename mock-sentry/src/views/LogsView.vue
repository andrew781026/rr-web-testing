<script setup lang="ts">
import { withBase } from '../api'
import { onMounted } from 'vue'
import { formatDate } from '../api'
import FilterBar from '../components/FilterBar.vue'
import { useEventsStore } from '../stores/events'
import { isSdkAttribute, useLogsStore, type LogEntry } from '../stores/logs'
import { downloadJson } from '../utils/download'

const store = useLogsStore()
const events = useEventsStore()
onMounted(() => store.fetchLogs())

/** Attributes passed to `Sentry.logger.*` (the SDK's own `sentry.*` ones are in the details). */
const customAttributes = (log: LogEntry) => Object.entries(log.attributes).filter(([k]) => !isSdkAttribute(k))

function exportFiltered() {
  downloadJson('logs-filtered', store.filtered)
}
</script>

<template>
  <main class="page">
    <header class="page__header">
      <h1>日誌</h1>
      <p class="muted">由 <code>Sentry.logger.info()</code> 等 API 送出的結構化日誌，伺服器重啟後仍會保留。</p>
    </header>

    <div class="toolbar">
      <FilterBar v-model="store.filters" :levels="store.levels" :projects="store.projects" placeholder="搜尋訊息或屬性…" />
      <div class="actions">
        <button :disabled="store.loading" @click="store.fetchLogs()">重新整理</button>
        <button :disabled="!store.filtered.length" @click="exportFiltered">匯出目前結果</button>
        <a class="button" :href="withBase('/api/export/logs')" download>匯出全部日誌</a>
        <button :disabled="store.loading || !store.logs.length" @click="events.clearAll().then(store.fetchLogs)">清除全部</button>
      </div>
    </div>

    <p v-if="store.error" class="error">{{ store.error }}</p>
    <p v-else-if="!store.logs.length" class="muted">尚未收到任何日誌。在 SDK 裡呼叫 <code>Sentry.logger.info('…')</code> 就會出現在這裡。</p>
    <p v-else-if="!store.filtered.length" class="muted">沒有符合條件的日誌。</p>
    <template v-else>
      <p class="muted">共 {{ store.filtered.length }} / {{ store.logs.length }} 筆</p>
      <table class="data-table logs-table">
        <thead>
          <tr><th>時間</th><th>等級</th><th>訊息</th><th>專案</th><th>Replay</th></tr>
        </thead>
        <tbody>
          <tr v-for="log in store.filtered" :key="log.id">
            <td class="mono">{{ formatDate(log.timestamp) }}</td>
            <td><span :class="['level', `level--${log.level}`]">{{ log.level }}</span></td>
            <td>
              <div class="log-message">{{ log.message }}</div>
              <div v-if="customAttributes(log).length" class="log-attrs">
                <code v-for="[k, v] in customAttributes(log)" :key="k">{{ k }}={{ v }}</code>
              </div>
              <details>
                <summary>全部屬性</summary>
                <pre>{{ log.attributes }}</pre>
              </details>
            </td>
            <td>{{ log.projectId }}</td>
            <td>
              <RouterLink v-if="log.replayId" :to="{ name: 'replay', params: { id: log.replayId } }">▶ 觀看</RouterLink>
              <span v-else class="muted">—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </template>
  </main>
</template>
