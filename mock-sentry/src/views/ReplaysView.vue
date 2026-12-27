<script setup lang="ts">
import { onMounted } from 'vue'
import { formatDate, formatDuration } from '../api'
import { useReplaysStore } from '../stores/replays'

const store = useReplaysStore()
onMounted(() => store.fetchReplays())

function pathOf(url: string | undefined) {
  if (!url) return '—'
  try {
    return new URL(url).pathname
  } catch {
    return url
  }
}
</script>

<template>
  <main class="page">
    <header class="page__title">
      <h1>Session Replays</h1>
      <p class="page__intro">SDK 以 rrweb 錄下畫面變化，約每 5 秒上傳一段；mock-sentry 會把同一個 replay 的片段接起來播放。</p>
    </header>

    <p v-if="store.error" class="error">{{ store.error }}</p>
    <p v-else-if="!store.replays.length" class="empty">尚未收到任何 replay。</p>
    <div v-else class="panel table-wrap">
    <table class="data-table">
      <thead>
        <tr><th>開始時間</th><th>長度</th><th>頁面</th><th>片段</th><th>錯誤</th><th></th></tr>
      </thead>
      <tbody>
        <tr v-for="r in store.replays" :key="r.id">
          <td>{{ formatDate(r.startedAt) }}</td>
          <td>{{ formatDuration(r.durationMs) }}</td>
          <td>{{ pathOf(r.urls[0]) }}</td>
          <td>{{ r.segmentCount }}</td>
          <td>
            <span v-if="r.errorIds.length" class="level level--error">{{ r.errorIds.length }}</span>
            <span v-else class="muted">0</span>
          </td>
          <td><RouterLink :to="{ name: 'replay', params: { id: r.id } }">▶ 播放</RouterLink></td>
        </tr>
      </tbody>
    </table>
    </div>
  </main>
</template>
