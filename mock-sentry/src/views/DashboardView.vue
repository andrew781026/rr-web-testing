<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { formatDate, formatDuration, formatTime, withBase } from '../api'
import TimelineChart from '../components/TimelineChart.vue'
import { useEventsStore } from '../stores/events'
import { useInsightsStore } from '../stores/insights'

const insights = useInsightsStore()
const events = useEventsStore()
onMounted(() => insights.fetchStats())
watch(() => insights.project, () => insights.fetchStats())

const stats = computed(() => insights.stats)
const isEmpty = computed(() => {
  const s = stats.value
  return !s || (!s.eventCount && !s.replayCount && !s.logCount && !s.vitalSampleCount)
})

const tiles = computed(() => {
  const s = stats.value
  if (!s) return []
  const errors = (s.byLevel.error ?? 0) + (s.byLevel.fatal ?? 0)
  return [
    { label: '事件', value: s.eventCount, to: '/events', note: `近 30 分鐘 +${s.recentEventCount}` },
    { label: 'Issues', value: s.issueCount, to: '/issues', note: `${s.errorIssueCount} 個是 error`, bad: s.errorIssueCount > 0 },
    { label: '錯誤', value: errors, to: '/issues', note: s.latestErrorAt ? `最近一筆 ${formatTime(s.latestErrorAt)}` : '目前沒有錯誤' },
    { label: 'Session Replays', value: s.replayCount, to: '/replays', note: s.longestReplayMs ? `最長 ${formatDuration(s.longestReplayMs)}` : '尚無錄影' },
    { label: '日誌', value: s.logCount, to: '/logs', note: 'Sentry.logger 送出' },
    { label: 'Web Vitals 樣本', value: s.vitalSampleCount, to: '/vitals', note: '依頁面算 p75' },
  ]
})

/** Levels from most to least severe, each bar scaled to the biggest count. */
const ORDER = ['fatal', 'error', 'warning', 'info', 'log', 'debug']
const levels = computed(() => {
  const entries = Object.entries(stats.value?.byLevel ?? {})
  const max = Math.max(1, ...entries.map(([, c]) => c))
  const rank = (level: string) => (ORDER.includes(level) ? ORDER.indexOf(level) : ORDER.length)
  return entries
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([level, count]) => ({ level, count, pct: `${Math.round((count / max) * 100)}%` }))
})

/** "清除全部資料" asks once before deleting, inside the page. */
const confirming = ref(false)
async function clearAll() {
  confirming.value = false
  await events.clearAll()
  await insights.fetchStats()
}
</script>

<template>
  <main class="page">
    <header class="page__header">
      <div class="page__title">
        <h1>儀表板</h1>
        <p class="page__intro">本機收到的錯誤、Replay、日誌與 Web Vitals，資料存在 <code>.data/store.json</code>，重啟後仍會保留。</p>
      </div>
      <div class="actions">
        <span class="inline-field" style="width: 220px">
          <label for="dashboard-project">專案</label>
          <select id="dashboard-project" v-model="insights.project" class="select">
            <option value="">全部專案</option>
            <option v-for="p in stats?.projects ?? []" :key="p" :value="p">專案 {{ p }}</option>
          </select>
        </span>
        <a class="btn btn--primary" :href="withBase('/api/export')" download>匯出全部資料</a>
        <button type="button" class="btn btn--danger" :disabled="isEmpty || events.loading" @click="confirming = true">清除全部資料</button>
      </div>
    </header>

    <div v-if="confirming" class="confirm" role="alert">
      <span>會刪除所有事件、日誌、Replay 與 Web Vitals，包含磁碟上的資料，無法復原。</span>
      <button type="button" class="btn btn--danger" @click="clearAll">確定清除</button>
      <button type="button" class="btn" @click="confirming = false">取消</button>
    </div>

    <p v-if="insights.error" class="error">{{ insights.error }}</p>
    <p v-else-if="!stats" class="muted">載入中…</p>

    <template v-else>
      <section class="tiles" aria-label="總覽">
        <RouterLink v-for="t in tiles" :key="t.label" :to="t.to" class="tile">
          <span class="tile__value">{{ t.value }}</span>
          <span class="tile__label">{{ t.label }}</span>
          <span :class="['tile__note', { 'tile__note--bad': t.bad }]">{{ t.note }}</span>
        </RouterLink>
      </section>

      <div class="dashboard-grid">
        <section class="card">
          <div class="card__head">
            <h2>近 30 分鐘事件數</h2>
            <span class="card__note">每格 1 分鐘</span>
          </div>
          <TimelineChart :points="stats.timeline" />
        </section>

        <section class="card">
          <h2>依等級</h2>
          <p v-if="!levels.length" class="muted">尚無事件。</p>
          <ul v-else class="level-bars">
            <li v-for="l in levels" :key="l.level">
              <div class="level-bars__row">
                <span :class="['level', `level--${l.level}`]">{{ l.level }}</span>
                <strong>{{ l.count }}</strong>
              </div>
              <div class="bar-track"><div :class="['bar-fill', `bar-fill--${l.level}`]" :style="{ width: l.pct }" /></div>
            </li>
          </ul>
        </section>
      </div>

      <section class="card">
        <div class="card__head">
          <h2>最常發生的 Issues</h2>
          <RouterLink to="/issues" class="card__note">查看全部 Issues</RouterLink>
        </div>
        <p v-if="!stats.topIssues.length" class="muted">尚無 issue。</p>
        <div v-else class="table-wrap">
          <table class="data-table" style="min-width: 640px">
            <thead>
              <tr><th>Issue</th><th>專案</th><th>等級</th><th class="num">次數</th><th>最後發生</th></tr>
            </thead>
            <tbody>
              <tr v-for="i in stats.topIssues" :key="i.id">
                <td><RouterLink class="title-link" :to="{ name: 'issue', params: { id: i.id } }">{{ i.groupTitle }}</RouterLink></td>
                <td class="muted">專案 {{ i.projectId }}</td>
                <td><span :class="['level', `level--${i.level}`]">{{ i.level }}</span></td>
                <td class="num">{{ i.count }}</td>
                <td class="muted">{{ formatDate(i.lastSeen) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </main>
</template>
