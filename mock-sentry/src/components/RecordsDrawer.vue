<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { formatTimeMs } from '../api'
import { downloadJson } from '../utils/download'

export interface DrawerRecord {
  timestamp: string | null
  source: 'crumb' | 'log' | 'error'
  category: string
  text: string
  data: string
  warning: boolean
}

/**
 * Side drawer for "see everything" views on the issue page, so the reader never leaves the page:
 * the session's breadcrumbs and logs merged by time, or the event's raw JSON.
 */
const props = defineProps<{
  mode: 'records' | 'json'
  subtitle: string
  records?: DrawerRecord[]
  json?: unknown
}>()
const emit = defineEmits<{ close: [] }>()

const filter = ref<'all' | 'crumb' | 'log'>('all')
const counts = computed(() => ({
  all: (props.records ?? []).filter((r) => r.source !== 'error').length,
  crumb: (props.records ?? []).filter((r) => r.source === 'crumb').length,
  log: (props.records ?? []).filter((r) => r.source === 'log').length,
}))
const shown = computed(() =>
  (props.records ?? []).filter((r) => filter.value === 'all' || r.source === 'error' || r.source === filter.value),
)
const SOURCE_LABEL = { crumb: 'BREADCRUMB', log: 'LOG', error: 'ERROR' }
const jsonText = computed(() => JSON.stringify(props.json ?? null, null, 2))

const copied = ref(false)
async function copyJson() {
  try {
    await navigator.clipboard.writeText(jsonText.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    // clipboard refused (insecure context): select the text so the reader can copy it
    const pre = document.querySelector('.drawer .json')
    if (pre) window.getSelection()?.selectAllChildren(pre)
  }
}

// keyboard: Esc closes, focus starts on the close button and goes back to the opener afterwards
const closeButton = ref<HTMLButtonElement | null>(null)
const opener = document.activeElement as HTMLElement | null
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(async () => {
  document.addEventListener('keydown', onKey)
  document.body.style.overflow = 'hidden'
  await nextTick()
  closeButton.value?.focus()
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.body.style.overflow = ''
  opener?.focus?.()
})
</script>

<template>
  <div class="drawer">
    <button type="button" class="drawer__scrim" aria-label="關閉抽屜" tabindex="-1" @click="emit('close')" />
    <section class="drawer__panel" role="dialog" aria-modal="true" aria-labelledby="drawer-title" data-testid="drawer">
      <header class="drawer__head">
        <div class="drawer__titlebar">
          <div class="page__title" style="gap: 4px">
            <h2 id="drawer-title">{{ mode === 'json' ? '原始 JSON' : '完整紀錄' }}</h2>
            <span class="card__note">{{ subtitle }}</span>
          </div>
          <button ref="closeButton" type="button" class="btn btn--icon" aria-label="關閉" @click="emit('close')">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div v-if="mode === 'records'" class="segmented" role="group" aria-label="來源">
          <button type="button" :aria-pressed="filter === 'all'" @click="filter = 'all'">全部 <span>{{ counts.all }}</span></button>
          <button type="button" :aria-pressed="filter === 'crumb'" @click="filter = 'crumb'">Breadcrumbs <span>{{ counts.crumb }}</span></button>
          <button type="button" :aria-pressed="filter === 'log'" @click="filter = 'log'">Logs <span>{{ counts.log }}</span></button>
        </div>
      </header>

      <div class="drawer__body">
        <template v-if="mode === 'records'">
          <p v-if="!shown.length" class="muted" style="padding: 24px">沒有紀錄。</p>
          <ol v-else class="records">
            <li
              v-for="(r, i) in shown"
              :key="i"
              :class="{ 'records__row--error': r.source === 'error', 'records__row--warning': r.warning && r.source !== 'error' }"
            >
              <span class="mono">{{ formatTimeMs(r.timestamp) }}</span>
              <div class="records__body">
                <div class="records__meta">
                  <span :class="['src', `src--${r.source}`]">{{ SOURCE_LABEL[r.source] }}</span>
                  <span>{{ r.category }}</span>
                </div>
                <span class="records__text">{{ r.text }}</span>
                <span v-if="r.data" class="records__data">{{ r.data }}</span>
              </div>
            </li>
          </ol>
        </template>
        <pre v-else class="json">{{ jsonText }}</pre>
      </div>

      <footer class="drawer__foot">
        <span>關閉後回到原本捲動的位置</span>
        <button v-if="mode === 'records'" type="button" class="btn btn--primary" :disabled="!shown.length" @click="downloadJson('records', shown)">匯出這段紀錄</button>
        <button v-else type="button" class="btn btn--primary" @click="copyJson">{{ copied ? '已複製' : '複製 JSON' }}</button>
      </footer>
    </section>
  </div>
</template>
