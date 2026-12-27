<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { formatClock, formatDate, formatOffset, formatPlayhead, formatTime, formatTimeMs, shortId, formatDuration } from '../api'
import RecordsDrawer, { type DrawerRecord } from '../components/RecordsDrawer.vue'
import ReplayPlayer from '../components/ReplayPlayer.vue'
import Sparkline from '../components/Sparkline.vue'
import StackTrace from '../components/StackTrace.vue'
import { useEventsStore, type Breadcrumb } from '../stores/events'
import { useIssuesStore } from '../stores/issues'
import { isSdkAttribute, useLogsStore, type LogEntry } from '../stores/logs'
import { useReplaysStore } from '../stores/replays'
import { CRUMB_GROUPS, describe, detail, groupOf, isWarning } from '../utils/breadcrumbs'

const props = defineProps<{ id: string }>()
const route = useRoute()
const router = useRouter()
const issues = useIssuesStore()
const eventsStore = useEventsStore()
const logsStore = useLogsStore()
const replaysStore = useReplaysStore()

const issue = computed(() => issues.current)
const event = computed(() => eventsStore.current)

watch(() => props.id, (id) => issues.fetchIssue(id), { immediate: true })
onMounted(() => logsStore.fetchLogs())
// stop live updates from refreshing an issue nobody is looking at
onBeforeUnmount(() => (issues.current = null))

// ---- which event: ?event=<id>, the latest by default ----
const eventId = computed(() => {
  const q = route.query.event
  return (typeof q === 'string' && q) || issue.value?.latestEventId || null
})
watch(eventId, (id) => id && eventsStore.fetchEvent(id), { immediate: true })

/** Events are newest first; readers count them oldest first ("第 21 筆，共 21 筆"). */
const position = computed(() => {
  const list = issue.value?.events ?? []
  const index = list.findIndex((e) => e.id === eventId.value)
  return { index, total: list.length, number: list.length - index }
})
const olderId = computed(() => issue.value?.events[position.value.index + 1]?.id ?? null)
const newerId = computed(() => (position.value.index > 0 ? issue.value?.events[position.value.index - 1]?.id : null) ?? null)
function showEvent(id: string | null) {
  if (id) router.replace({ query: { ...route.query, event: id }, hash: '#event' })
}

const eventTime = computed(() => (event.value ? Date.parse(event.value.timestamp) : 0))

/** Context worth a glance: environment, release, browser, OS and the page. */
const tags = computed(() => {
  const e = event.value
  if (!e) return []
  const raw = (e.raw ?? {}) as {
    release?: string
    contexts?: { browser?: { name?: string; version?: string }; os?: { name?: string; version?: string } }
    tags?: Record<string, unknown>
  }
  const list: { k: string; v: string }[] = []
  const add = (k: string, v: unknown) => v != null && v !== '' && list.push({ k, v: String(v) })
  add('environment', e.environment)
  add('release', raw.release)
  const b = raw.contexts?.browser
  if (b?.name) add('browser', [b.name, b.version?.split('.')[0]].filter(Boolean).join(' '))
  const os = raw.contexts?.os
  if (os?.name) add('os', [os.name, os.version].filter(Boolean).join(' '))
  if (e.url) {
    try {
      const u = new URL(e.url)
      add('url', u.host + u.pathname)
    } catch {
      add('url', e.url)
    }
  }
  for (const [k, v] of Object.entries(raw.tags ?? {})) if (k !== 'replayId') add(k, v)
  if (e.replayId) add('replayId', shortId(e.replayId))
  return list
})

// ---- breadcrumbs ----
const crumbs = computed(() => event.value?.breadcrumbs ?? [])
const crumbFilter = ref('all')
const crumbChips = computed(() => {
  const chips = [{ id: 'all', label: '全部', count: crumbs.value.length }]
  for (const g of CRUMB_GROUPS) {
    const count = crumbs.value.filter((b) => groupOf(b) === g.id).length
    if (count) chips.push({ id: g.id, label: g.label, count })
  }
  const warnings = crumbs.value.filter((b) => isWarning(b.level)).length
  if (warnings) chips.push({ id: 'warning', label: '警告', count: warnings })
  return chips
})
const shownCrumbs = computed(() =>
  crumbs.value.filter((b) =>
    crumbFilter.value === 'all' ? true : crumbFilter.value === 'warning' ? isWarning(b.level) : groupOf(b) === crumbFilter.value,
  ),
)
const relToEvent = (iso: string | null) => (iso ? formatOffset(Date.parse(iso) - eventTime.value) : '')
const isError = computed(() => !!event.value?.exceptions.length)

// ---- session replay ----
const replays = computed(() => issue.value?.replays ?? [])
const selectedReplayId = ref<string | null>(null)
watch(
  [() => event.value?.replayId, replays],
  ([eventReplay]) => {
    const ids = replays.value.map((r) => r.id)
    if (eventReplay && ids.includes(eventReplay)) selectedReplayId.value = eventReplay
    else if (!selectedReplayId.value || !ids.includes(selectedReplayId.value)) selectedReplayId.value = ids[0] ?? null
  },
  { immediate: true },
)
watch(selectedReplayId, (id) => id && replaysStore.fetchReplay(id), { immediate: true })

const replay = computed(() => (replaysStore.current?.id === selectedReplayId.value ? replaysStore.current : null))
/** rrweb needs a full snapshot (type 2) to render anything. */
const playable = computed(() => replay.value?.events.some((e) => e.type === 2) ?? false)
const replayStart = computed(() => replay.value?.events[0]?.timestamp ?? 0)
/** The error inside the selected replay, as ms from its start (only when this event belongs to it). */
const errorOffset = computed(() =>
  replay.value && event.value?.replayId === replay.value.id ? eventTime.value - replayStart.value : null,
)
const player = ref<InstanceType<typeof ReplayPlayer> | null>(null)
const steps = computed(() => {
  if (errorOffset.value == null) return []
  const list = crumbs.value
    .filter((b) => b.timestamp)
    .map((b) => ({ at: Date.parse(b.timestamp!) - replayStart.value, text: describe(b) || b.category || b.type, kind: isWarning(b.level) ? 'warning' : '' }))
    .filter((s) => s.at >= 0)
  list.push({ at: errorOffset.value, text: event.value!.title, kind: 'error' })
  return list
})
const errorIdsInReplay = (r: { errorIds: string[] }) => r.errorIds.length

// ---- logs: the same session's logs, lined up on the error ----
const logQuery = ref('')
const logLevel = ref('')
const nearError = ref(true)
/** Logs from the event's replay session; without a replay, every log of the project. */
const sessionLogs = computed(() => {
  const e = event.value
  if (!e) return []
  return logsStore.logs
    .filter((l) => l.projectId === e.projectId && (!e.replayId || l.replayId === e.replayId))
    .slice()
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
})
const customAttributes = (log: LogEntry) =>
  Object.entries(log.attributes)
    .filter(([k]) => !isSdkAttribute(k))
    .map(([k, v]) => `${k}=${v}`)
    .join(' ')
const shownLogs = computed(() => {
  const q = logQuery.value.trim().toLowerCase()
  return sessionLogs.value.filter(
    (l) =>
      (!nearError.value || Math.abs(Date.parse(l.timestamp) - eventTime.value) <= 30_000) &&
      (!logLevel.value || l.level === logLevel.value) &&
      (!q || l.message.toLowerCase().includes(q) || customAttributes(l).toLowerCase().includes(q)),
  )
})
const logsBefore = computed(() => shownLogs.value.filter((l) => Date.parse(l.timestamp) <= eventTime.value))
const logsAfter = computed(() => shownLogs.value.filter((l) => Date.parse(l.timestamp) > eventTime.value))
const logLevels = computed(() => [...new Set(sessionLogs.value.map((l) => l.level))])

// ---- drawer ----
const drawer = ref<null | 'records' | 'json'>(null)
const records = computed<DrawerRecord[]>(() => {
  const e = event.value
  if (!e) return []
  const list: DrawerRecord[] = [
    ...crumbs.value.map((b: Breadcrumb) => ({
      timestamp: b.timestamp,
      source: 'crumb' as const,
      category: b.category ?? b.type,
      text: describe(b),
      data: detail(b),
      warning: isWarning(b.level),
    })),
    ...sessionLogs.value.map((l) => ({
      timestamp: l.timestamp,
      source: 'log' as const,
      category: String(l.attributes.category ?? l.level),
      text: l.message,
      data: customAttributes(l),
      warning: isWarning(l.level),
    })),
    { timestamp: e.timestamp, source: 'error', category: isError.value ? 'exception' : e.level, text: e.title, data: issue.value?.culprit ?? '', warning: false },
  ]
  return list.sort((a, b) => (a.timestamp ?? '').localeCompare(b.timestamp ?? ''))
})

// ---- section tabs: jump within the page; the one in view is marked ----
const activeSection = ref('event')
const tabs = computed(() => [
  { id: 'event', label: '事件詳情', count: issue.value?.count ?? 0 },
  { id: 'breadcrumbs', label: 'Breadcrumbs', count: crumbs.value.length },
  { id: 'replay', label: 'Session Replay', count: replays.value.length },
  { id: 'logs', label: 'Logs', count: shownLogs.value.length },
])
let frame = 0
function trackSection() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    let current = 'event'
    for (const t of tabs.value) {
      const el = document.getElementById(t.id)
      if (el && el.getBoundingClientRect().top <= 140) current = t.id
    }
    activeSection.value = current
  })
}
onMounted(() => window.addEventListener('scroll', trackSection, { passive: true }))
onBeforeUnmount(() => window.removeEventListener('scroll', trackSection))

// follow a #section in the URL once the page has content (e.g. "有 Replay" from the issues list)
const scrolledToHash = ref(false)
watch(
  () => !!issue.value && !!event.value,
  async (ready) => {
    if (!ready || scrolledToHash.value || !route.hash) return
    scrolledToHash.value = true
    await nextTick()
    document.getElementById(route.hash.slice(1))?.scrollIntoView()
  },
  { immediate: true },
)
</script>

<template>
  <main class="page page--issue">
    <nav class="crumb-nav" aria-label="位置">
      <RouterLink to="/issues">Issues</RouterLink><span aria-hidden="true">/</span>
      <span v-if="issue">專案 {{ issue.projectId }}</span>
    </nav>

    <p v-if="issues.error" class="error">{{ issues.error }}</p>
    <p v-else-if="!issue" class="muted">載入中…</p>

    <template v-else>
      <div>
        <section class="issue-head" aria-label="Issue">
          <div class="issue-head__main">
            <div class="issue-head__kicker">
              <span :class="['level', `level--${issue.level}`]">{{ issue.level }}</span>
              <span>依「例外類型 + 出錯位置」分組</span>
            </div>
            <h1>{{ issue.groupTitle }}</h1>
            <span v-if="issue.culprit" class="issue-head__culprit">{{ issue.culprit }}</span>
          </div>
          <dl class="issue-stats">
            <div><dt>事件</dt><dd data-testid="issue-event-count">{{ issue.count }}</dd></div>
            <div><dt>使用者</dt><dd>{{ issue.userCount || '—' }}</dd></div>
            <div><dt>首次 / 最後</dt><dd class="small">{{ formatClock(issue.firstSeen) }} / {{ formatClock(issue.lastSeen) }}</dd></div>
            <Sparkline :values="issue.trend" :label="`近 12 分鐘事件趨勢，共 ${issue.trend.reduce((a, b) => a + b, 0)} 筆`" />
          </dl>
        </section>
      </div>

      <nav class="section-tabs" aria-label="跳到區段">
        <a v-for="t in tabs" :key="t.id" :href="`#${t.id}`" :aria-current="activeSection === t.id ? 'location' : undefined">
          {{ t.label }}<span class="count-badge">{{ t.count }}</span>
        </a>
      </nav>

      <!-- 事件詳情 -->
      <section id="event" class="issue-section" aria-labelledby="event-h">
        <div class="issue-section__title">
          <h2 id="event-h">事件詳情</h2>
          <span>{{ issue.count }} 筆事件{{ position.index === 0 ? '，正在看最新一筆' : '' }}</span>
        </div>

        <p v-if="eventsStore.error" class="error">{{ eventsStore.error }}</p>
        <p v-else-if="!event" class="muted">載入中…</p>
        <template v-else>
          <div class="event-bar" data-testid="event-bar">
            <div class="event-bar__info">
              <strong>第 {{ position.number }} 筆，共 {{ position.total }} 筆</strong>
              <span>{{ formatDate(event.timestamp) }}</span>
              <span>訊息：{{ event.title }}</span>
              <a v-if="event.replayId" href="#replay">
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M7 5l12 7-12 7z" /></svg>
                這筆有 Replay
              </a>
            </div>
            <div class="actions" style="gap: 8px">
              <button type="button" class="btn" :disabled="!olderId" @click="showEvent(olderId)">
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                上一筆
              </button>
              <button type="button" class="btn" :disabled="!newerId" @click="showEvent(newerId)">
                下一筆
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6" /></svg>
              </button>
              <button type="button" class="btn" @click="drawer = 'json'">
                原始 JSON
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-8 8M10 6H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" /></svg>
              </button>
            </div>
          </div>

          <ul v-if="tags.length" class="tags" aria-label="Tags">
            <li v-for="t in tags" :key="t.k" class="tag"><span class="tag__k">{{ t.k }}</span><span class="tag__v">{{ t.v }}</span></li>
          </ul>

          <section class="card" aria-labelledby="stack-h">
            <div class="card__head">
              <h3 id="stack-h">Stack Trace</h3>
              <span class="card__note">最新的呼叫在最上面</span>
            </div>
            <p v-if="!event.exceptions.length" class="muted">這筆事件以訊息送出（captureMessage），沒有 stack trace。</p>
            <StackTrace v-for="(ex, i) in event.exceptions" :key="i" :exception="ex" />
          </section>
        </template>
      </section>

      <!-- Breadcrumbs -->
      <section id="breadcrumbs" class="issue-section" aria-labelledby="crumbs-h">
        <div class="issue-section__head">
          <div class="issue-section__title">
            <h2 id="crumbs-h">Breadcrumbs</h2>
            <span v-if="event">第 {{ position.number }} 筆事件發生前的 {{ crumbs.length }} 筆紀錄，時間以事件為 0 秒</span>
          </div>
          <button type="button" class="btn" :disabled="!event" @click="drawer = 'records'">
            查看完整紀錄
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-8 8M10 6H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" /></svg>
          </button>
        </div>
        <template v-if="event">
          <p v-if="!crumbs.length" class="empty">這筆事件沒有 breadcrumbs。</p>
          <template v-else>
            <div class="chips" role="group" aria-label="依類別篩選">
              <button v-for="c in crumbChips" :key="c.id" type="button" class="chip" :aria-pressed="crumbFilter === c.id" @click="crumbFilter = c.id">
                {{ c.label }}<span class="chip__count">{{ c.count }}</span>
              </button>
            </div>
            <div class="panel table-wrap">
              <ol class="timeline" data-testid="breadcrumbs">
                <li class="timeline__row timeline__row--head" aria-hidden="true">
                  <span>時間</span><span style="text-align: right">距事件</span><span>類別</span><span>內容</span><span>資料</span>
                </li>
                <li v-for="(b, i) in shownCrumbs" :key="i" :class="['timeline__row', { 'timeline__row--warning': isWarning(b.level) }]">
                  <span class="timeline__time">{{ formatTimeMs(b.timestamp) }}</span>
                  <span class="timeline__rel">{{ relToEvent(b.timestamp) }}</span>
                  <span class="timeline__cat"><span class="timeline__dot" aria-hidden="true" />{{ b.category ?? b.type }}</span>
                  <span class="timeline__text">{{ describe(b) }}</span>
                  <span class="timeline__data">{{ detail(b) }}</span>
                </li>
                <li class="timeline__row timeline__row--error">
                  <span class="timeline__time">{{ formatTimeMs(event.timestamp) }}</span>
                  <span class="timeline__rel">0.000s</span>
                  <span class="timeline__cat"><span class="timeline__dot" aria-hidden="true" />{{ isError ? 'exception' : event.level }}</span>
                  <span class="timeline__text">{{ event.title }}</span>
                  <a href="#event" class="timeline__data" style="color: var(--bad); font-weight: 600">看 Stack Trace</a>
                </li>
              </ol>
            </div>
          </template>
        </template>
      </section>

      <!-- Session Replay -->
      <section id="replay" class="issue-section" aria-labelledby="replay-h">
        <div class="issue-section__title">
          <h2 id="replay-h">Session Replay</h2>
          <span>{{ replays.length ? `這個 Issue 有 ${replays.length} 段錄影` : '這個 Issue 還沒有錄影' }}</span>
        </div>
        <p v-if="!replays.length" class="empty">
          這個 Issue 的事件都沒有 Session Replay。SDK 啟用 <code>replayIntegration</code> 後，片段約每 5 秒上傳一次。
        </p>
        <template v-else>
          <div class="replay-cards" role="group" aria-label="選擇錄影">
            <button
              v-for="r in replays"
              :key="r.id"
              type="button"
              class="replay-card"
              :aria-pressed="selectedReplayId === r.id"
              @click="selectedReplayId = r.id"
            >
              <span class="replay-card__top"><span class="replay-card__id">{{ shortId(r.id) }}</span><span class="card__note">{{ formatDuration(r.durationMs) }}</span></span>
              <span class="replay-card__sub">{{ formatTime(r.startedAt) }} · {{ errorIdsInReplay(r) }} 個錯誤</span>
            </button>
          </div>

          <div class="replay-layout">
            <section class="replay-stage" aria-label="播放器">
              <p v-if="replaysStore.error" class="error" style="padding: 20px">{{ replaysStore.error }}</p>
              <p v-else-if="!replay" class="muted" style="padding: 20px">載入錄影中…</p>
              <p v-else-if="!playable" class="muted" style="padding: 20px">這段錄影還沒有完整的畫面快照，無法播放。</p>
              <ReplayPlayer v-else ref="player" :key="replay.id" :events="replay.events" :start-at="errorOffset != null ? Math.max(0, errorOffset - 1500) : null" />
              <div v-if="replay" class="replay-stage__bar">
                <span v-if="errorOffset != null" class="level level--error">錯誤發生於 {{ formatPlayhead(errorOffset) }}</span>
                <span v-else>這段錄影不含目前這筆事件</span>
                <button v-if="errorOffset != null && playable" type="button" class="btn btn--danger" @click="player?.goto(errorOffset - 1500)">跳到錯誤</button>
              </div>
            </section>

            <section v-if="steps.length" class="card steps">
              <h3>操作時間軸</h3>
              <p class="card__note">點一筆就跳到那一刻</p>
              <ol>
                <li v-for="(s, i) in steps" :key="i">
                  <button type="button" :class="s.kind ? `steps__row--${s.kind}` : ''" @click="player?.goto(s.at)">
                    <span class="steps__t">{{ formatPlayhead(s.at) }}</span>{{ s.text }}
                  </button>
                </li>
              </ol>
            </section>
          </div>
        </template>
      </section>

      <!-- Logs -->
      <section id="logs" class="issue-section" aria-labelledby="logs-h">
        <div class="issue-section__head">
          <div class="issue-section__title">
            <h2 id="logs-h">Logs</h2>
            <span v-if="event">{{ shownLogs.length }} 筆，{{ event.replayId ? `來自 Replay ${shortId(event.replayId)} 這段 session` : `專案 ${event.projectId} 的日誌` }}</span>
          </div>
        </div>
        <form class="filter-panel filter-panel--row" role="search" aria-label="篩選日誌" @submit.prevent>
          <label class="visually-hidden" for="log-search">搜尋日誌</label>
          <input id="log-search" v-model="logQuery" class="input input--search grow" type="search" placeholder="訊息或屬性，例如 game.move" />
          <span class="inline-field fixed">
            <label for="log-level">等級</label>
            <select id="log-level" v-model="logLevel" class="select">
              <option value="">全部</option>
              <option v-for="l in logLevels" :key="l" :value="l">{{ l }}</option>
            </select>
          </span>
          <label class="check"><input v-model="nearError" type="checkbox" />只看事件前後 30 秒</label>
          <button type="button" class="btn" :disabled="!event" @click="drawer = 'records'">
            查看完整紀錄
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-8 8M10 6H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" /></svg>
          </button>
        </form>

        <p v-if="logsStore.error" class="error">{{ logsStore.error }}</p>
        <p v-else-if="event && !sessionLogs.length" class="empty">這段 session 沒有日誌。在 SDK 裡呼叫 <code>Sentry.logger.info('…')</code> 就會出現在這裡。</p>
        <div v-else-if="event" class="panel table-wrap">
          <table class="data-table logs-table" style="min-width: 760px" data-testid="issue-logs">
            <thead>
              <tr><th style="width: 130px">時間</th><th style="width: 90px">等級</th><th>訊息</th><th>屬性</th></tr>
            </thead>
            <tbody>
              <tr v-for="l in logsBefore" :key="l.id" :class="{ 'log-row--warn': isWarning(l.level) }">
                <td class="log-time">{{ formatTimeMs(l.timestamp) }}</td>
                <td><span :class="['level', `level--${l.level}`]">{{ l.level }}</span></td>
                <td class="log-message">{{ l.message }}</td>
                <td class="log-attrs-inline">{{ customAttributes(l) }}</td>
              </tr>
              <tr class="log-divider">
                <td colspan="4">
                  <a href="#event"><span class="mono">{{ formatTimeMs(event.timestamp) }}</span>{{ event.title }} · 回到事件詳情</a>
                </td>
              </tr>
              <tr v-for="l in logsAfter" :key="l.id" :class="{ 'log-row--warn': isWarning(l.level) }">
                <td class="log-time">{{ formatTimeMs(l.timestamp) }}</td>
                <td><span :class="['level', `level--${l.level}`]">{{ l.level }}</span></td>
                <td class="log-message">{{ l.message }}</td>
                <td class="log-attrs-inline">{{ customAttributes(l) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <RecordsDrawer
      v-if="drawer && event"
      :mode="drawer"
      :subtitle="drawer === 'json' ? `第 ${position.number} 筆事件，mock-sentry 收到的原始內容` : event.replayId ? `Replay ${shortId(event.replayId)} 這段 session 的 Breadcrumbs 與 Logs，依時間排列` : '這筆事件的 Breadcrumbs 與同專案的 Logs，依時間排列'"
      :records="records"
      :json="event.raw"
      @close="drawer = null"
    />
  </main>
</template>
