<script setup lang="ts">
import { withBase } from '../api'
import { computed, onMounted } from 'vue'
import { formatDate } from '../api'
import TimelineChart from '../components/TimelineChart.vue'
import { useInsightsStore } from '../stores/insights'

const insights = useInsightsStore()
onMounted(() => insights.fetchStats())

const stats = computed(() => insights.stats)
const tiles = computed(() => {
  const s = stats.value
  if (!s) return []
  return [
    { label: '事件', value: s.eventCount, to: '/events' },
    { label: 'Issues', value: s.issueCount, to: '/issues' },
    { label: '錯誤', value: s.byLevel.error ?? 0, to: '/events' },
    { label: 'Session Replays', value: s.replayCount, to: '/replays' },
    { label: '日誌', value: s.logCount, to: '/logs' },
    { label: 'Web Vitals 樣本', value: s.vitalSampleCount, to: '/vitals' },
  ]
})
</script>

<template>
  <main class="page">
    <header class="page__header">
      <h1>儀表板</h1>
      <div class="actions"><a class="button" :href="withBase('/api/export')" download>匯出全部資料</a></div>
    </header>

    <p v-if="insights.error" class="error">{{ insights.error }}</p>
    <p v-else-if="!stats" class="muted">載入中…</p>

    <template v-else>
      <section class="tiles">
        <RouterLink v-for="t in tiles" :key="t.label" :to="t.to" class="tile">
          <span class="tile__value">{{ t.value }}</span>
          <span class="tile__label">{{ t.label }}</span>
        </RouterLink>
      </section>

      <div class="dashboard-grid">
        <section class="card">
          <h2>近 30 分鐘事件數</h2>
          <TimelineChart :points="stats.timeline" />
        </section>

        <section class="card">
          <h2>依等級</h2>
          <p v-if="!Object.keys(stats.byLevel).length" class="muted">尚無事件。</p>
          <ul v-else class="level-list">
            <li v-for="(count, level) in stats.byLevel" :key="level">
              <span :class="['level', `level--${level}`]">{{ level }}</span>
              <strong>{{ count }}</strong>
            </li>
          </ul>
        </section>
      </div>

      <section class="card">
        <h2>最常發生的 Issues</h2>
        <p v-if="!stats.topIssues.length" class="muted">尚無 issue。</p>
        <table v-else class="data-table">
          <thead><tr><th>Issue</th><th>等級</th><th>次數</th><th>最後發生</th></tr></thead>
          <tbody>
            <tr v-for="i in stats.topIssues" :key="i.id">
              <td><RouterLink :to="{ name: 'issue', params: { id: i.id } }">{{ i.title }}</RouterLink></td>
              <td><span :class="['level', `level--${i.level}`]">{{ i.level }}</span></td>
              <td>{{ i.count }}</td>
              <td>{{ formatDate(i.lastSeen) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </main>
</template>
