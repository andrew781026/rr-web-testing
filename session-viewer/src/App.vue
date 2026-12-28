<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AgentCard from './components/AgentCard.vue'
import AgentDrawer from './components/AgentDrawer.vue'
import ItemView from './components/ItemView.vue'
import LoadScreen from './components/LoadScreen.vue'
import Overview from './components/Overview.vue'
import SessionHeader from './components/SessionHeader.vue'
import SessionLink from './components/SessionLink.vue'
import SideBar from './components/SideBar.vue'
import StatusPill from './components/StatusPill.vue'
import { SAMPLE, SAMPLES } from './data/sample'
import { countSystem, isVisible } from './lib/filter'
import { groupTools, orphanAgents, parseSessionText } from './lib/session'
import { applyTheme, loadTheme, nextTheme, saveTheme, THEME_LABEL, type ThemeMode } from './lib/theme'
import { view } from './state'
import type { Agent, Session, SessionRef } from './types'

// ---------- 載入 ----------
type Source = { type: 'sample' } | { type: 'src'; url: URL } | { type: 'file' }
const phase = ref<'empty' | 'loading' | 'ready'>('empty')
const session = ref<Session | null>(null)
const warnings = ref<string[]>([])
const loadError = ref('')
const source = ref<Source | null>(null)

function show(text: string, src: Source) {
  const r = parseSessionText(text)
  if (!r.ok) {
    loadError.value = r.error
    phase.value = 'empty'
    return
  }
  session.value = r.session
  warnings.value = r.warnings
  source.value = src
  loadError.value = ''
  phase.value = 'ready'
  document.title = `${r.session.title} · Session 紀錄`
  void afterLoad()
}

function showSample(id?: string | null) {
  const s = SAMPLES.find((x) => x.id === id) ?? SAMPLE
  show(JSON.stringify(s), { type: 'sample' })
}

async function loadFromUrl() {
  const params = new URLSearchParams(location.search)
  if (params.has('sample')) return showSample(params.get('sample'))
  const src = params.get('src')
  if (!src) return
  let url: URL
  try {
    url = new URL(src, location.href)
  } catch {
    loadError.value = '網址參數 src 不是有效的路徑。'
    return
  }
  // 不向其他網站發請求：只開啟同網站的檔案
  if (url.origin !== location.origin) {
    loadError.value = '只能開啟和檢視器同一個網站的檔案（src 請用相對路徑）。'
    return
  }
  phase.value = 'loading'
  try {
    const res = await fetch(url, { credentials: 'same-origin' })
    if (!res.ok) throw new Error(`讀取失敗（HTTP ${res.status}）`)
    show(await res.text(), { type: 'src', url })
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : '讀取失敗'
    phase.value = 'empty'
  }
}

async function openFile(file: File) {
  phase.value = 'loading'
  try {
    show(await file.text(), { type: 'file' })
  } catch {
    loadError.value = '讀不到這個檔案。'
    phase.value = 'empty'
  }
}

function reset() {
  session.value = null
  phase.value = 'empty'
  loadError.value = ''
  drawerAgent.value = null
  view.query = ''
  history.replaceState(null, '', location.pathname)
  document.title = 'Session 紀錄檢視器'
}

/** 前後 session 的連結：範例用 ?sample=，從網址開啟的用 ?src=，本機檔案沒有可連的位置 */
function hrefOf(r: SessionRef): string | null {
  const src = source.value
  if (src?.type === 'sample') return SAMPLES.some((s) => s.id === r.id) ? `?sample=${encodeURIComponent(r.id)}` : null
  if (src?.type === 'src' && r.src) {
    const u = new URL(r.src, src.url)
    return u.origin === location.origin ? `?src=${encodeURIComponent(u.pathname + u.search)}` : null
  }
  return null
}

// ---------- 配色 ----------
const storage = (() => {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
})()
const theme = ref<ThemeMode>(loadTheme(storage))
watch(
  theme,
  (m) => {
    applyTheme(document.documentElement, m)
    saveTheme(storage, m)
  },
  { immediate: true },
)

// ---------- 內容 ----------
const agentMap = computed(() => new Map<number, Agent>((session.value?.agents ?? []).map((a) => [a.n, a])))
const opts = computed(() => ({ mode: view.mode, showTools: view.showTools, showSystem: view.showSystem }))
const turns = computed(() =>
  (session.value?.turns ?? []).map((t) => ({ turn: t, items: groupTools(t.items).filter((i) => isVisible(i, opts.value)) })),
)
const hiddenSystem = computed(() => (session.value?.turns ?? []).reduce((n, t) => n + countSystem(t.items), 0))
const orphans = computed(() => (session.value ? orphanAgents(session.value) : []))
const runningAgents = computed(() => (session.value?.agents ?? []).filter((a) => a.status === 'running'))

// ---------- 捲動與目錄 ----------
const activeTurn = ref<number | null>(null)
const activeAgent = ref<number | null>(null)

function scrollTo(id: string) {
  const el = document.getElementById(id)
  if (!el) return false
  el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  history.replaceState(null, '', `${location.search}#${id}`)
  return true
}
function jumpTurn(n: number) {
  activeTurn.value = n
  scrollTo(`turn-${n}`)
}
async function jumpAgent(n: number) {
  activeAgent.value = n
  if (!document.getElementById(`agent-${n}`) && view.mode === 'conversation') {
    view.mode = 'all'
    await nextTick()
  }
  scrollTo(`agent-${n}`)
}

let observer: IntersectionObserver | null = null
function observe() {
  observer?.disconnect()
  if (typeof IntersectionObserver === 'undefined' || !conv.value) return
  observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        const el = e.target as HTMLElement
        if (el.dataset.turnHead) activeTurn.value = Number(el.dataset.turnHead)
        else if (el.dataset.agent) activeAgent.value = Number(el.dataset.agent)
      }
    },
    { rootMargin: '-60px 0px -65% 0px' },
  )
  conv.value.querySelectorAll('[data-turn-head], [data-agent]').forEach((el) => observer!.observe(el))
}

async function afterLoad() {
  await nextTick()
  observe()
  const id = location.hash.slice(1)
  if (/^(turn|agent)-\d+$/.test(id)) scrollTo(id)
}
watch(turns, () => nextTick(observe))

// ---------- 抽屜 ----------
const drawerAgent = ref<number | null>(null)
const drawerRef = ref<InstanceType<typeof AgentDrawer> | null>(null)
let drawerTrigger: HTMLElement | null = null
function openDrawer(n: number, trigger: HTMLElement) {
  drawerTrigger = trigger
  drawerAgent.value = n
}
async function closeDrawer() {
  drawerAgent.value = null
  await nextTick()
  drawerTrigger?.focus()
}
async function backToCard() {
  const n = drawerAgent.value
  await closeDrawer()
  if (n !== null) await jumpAgent(n)
}
watch(drawerAgent, (n) => (document.body.style.overflow = n === null ? '' : 'hidden'))

// ---------- 搜尋 ----------
// 範圍：抽屜開著時只搜抽屜，否則搜「對話」區塊目前顯示的內容（篩選掉的不算）；收合的內容有符合時會自動展開。
const conv = ref<HTMLElement | null>(null)
const side = ref<InstanceType<typeof SideBar> | null>(null)
const hitIndex = ref(0)
const hitTotal = ref(0)
const scopeLabel = computed(() => (drawerAgent.value !== null ? '（完整過程內）' : ''))

function hits(): HTMLElement[] {
  const scope = drawerAgent.value !== null ? (drawerRef.value?.body as HTMLElement | null | undefined) : conv.value
  return scope ? [...scope.querySelectorAll<HTMLElement>('mark[data-hit]')] : []
}
function applyCurrent(scroll: boolean) {
  const list = hits()
  hitTotal.value = list.length
  if (hitIndex.value >= list.length) hitIndex.value = 0
  list.forEach((m, i) => m.classList.toggle('cur', i === hitIndex.value))
  if (scroll && list[hitIndex.value]) list[hitIndex.value].scrollIntoView({ block: 'center' })
}
async function refreshHits(scroll: boolean) {
  await nextTick()
  await nextTick() // 自動展開的內容在下一輪才渲染
  applyCurrent(scroll)
}
watch(
  () => view.query,
  () => {
    hitIndex.value = 0
    void refreshHits(true)
  },
)
watch([opts, drawerAgent, () => view.tick, session], () => void refreshHits(false))
function step(d: number) {
  const total = hits().length
  if (!total) return
  hitIndex.value = (hitIndex.value + d + total) % total
  applyCurrent(true)
}

// ---------- 鍵盤 ----------
function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null
  const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
  if (e.key === 'Escape' && drawerAgent.value !== null) {
    e.preventDefault()
    void closeDrawer()
  } else if (e.key === '/' && !typing && phase.value === 'ready') {
    e.preventDefault()
    side.value?.focus()
  }
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  void loadFromUrl()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  observer?.disconnect()
})
</script>

<template>
  <LoadScreen v-if="phase !== 'ready' || !session" :error="loadError" :loading="phase === 'loading'" @file="openFile" @sample="showSample()" />
  <div v-else class="sv">
    <header class="top">
      <div class="top-title">{{ session.title }}<small v-if="session.date">{{ session.date }}</small></div>
      <button class="btn btn-sm" type="button" data-open-other @click="reset">開啟其他紀錄</button>
      <button class="btn btn-sm" type="button" data-theme-toggle :aria-label="`配色：${THEME_LABEL[theme]}（按一下切換）`" @click="theme = nextTheme(theme)">配色：{{ THEME_LABEL[theme] }}</button>
    </header>
    <div class="layout">
      <SideBar
        ref="side"
        :session="session"
        :active-turn="activeTurn"
        :active-agent="activeAgent"
        :hit-index="hitIndex"
        :hit-total="hitTotal"
        :hidden-system="hiddenSystem"
        :scope-label="scopeLabel"
        @turn="jumpTurn"
        @agent="jumpAgent"
        @next="step(1)"
        @prev="step(-1)"
      />
      <main class="main">
        <SessionHeader :session="session" :warnings="warnings" :href-of="hrefOf" @jump="jumpAgent" />
        <Overview v-if="session.turns.length" :session="session" @turn="jumpTurn" @agent="jumpAgent" />

        <section ref="conv" aria-labelledby="conv-title" data-conversation>
          <h2 id="conv-title" class="h2"><span>對話</span></h2>
          <div v-if="!session.turns.length" class="notice" role="status" data-empty>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16v.5" /></svg>
            <p>這份紀錄沒有任何使用者要求。</p>
          </div>
          <template v-for="{ turn, items } in turns" :key="turn.n">
            <div :id="`turn-${turn.n}`" class="turn-head" :data-turn-head="turn.n">
              <span>第 {{ turn.n }} 個要求<template v-if="turn.time"> · {{ turn.time }}</template></span><StatusPill :status="turn.status" /><span class="line" />
            </div>
            <ItemView v-for="(item, i) in items" :key="i" :item="item" :agents="agentMap" @open="openDrawer" @jump="jumpAgent" />
          </template>

          <template v-if="orphans.length && view.mode !== 'conversation'">
            <h2 class="h2"><span>找不到交辦位置的 subagent</span><span>主對話裡沒有對應的交辦紀錄</span></h2>
            <AgentCard v-for="a in orphans" :key="a.n" :agent="a" @open="openDrawer" />
          </template>

          <div v-if="session.turns.length" class="endcap">
            <span>紀錄到 {{ session.end || '—' }} 結束<template v-for="a in runningAgents" :key="a.n"> · #{{ a.n }} {{ a.role }} 尚未回報</template></span>
            <SessionLink v-if="session.next" :ref_="session.next" dir="next" :href="hrefOf(session.next)" label="接著看下一段（/clear 後）" />
          </div>
        </section>
      </main>
    </div>
    <AgentDrawer v-if="drawerAgent !== null && agentMap.get(drawerAgent)" ref="drawerRef" :agent="agentMap.get(drawerAgent)!" @close="closeDrawer" @back="backToCard" />
  </div>
</template>
