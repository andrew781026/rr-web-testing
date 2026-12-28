<script setup lang="ts">
// 側欄：搜尋、「顯示」篩選、全部展開／收合、使用者要求與 subagent 目錄、匯出說明
import { ref } from 'vue'
import { VIEW_LABEL, type ViewMode } from '../lib/filter'
import { statusClass, statusLabel } from '../lib/roles'
import { truncate } from '../lib/text'
import { setAllExpanded, view } from '../state'
import type { Session } from '../types'
import RoleBadge from './RoleBadge.vue'

defineProps<{ session: Session; activeTurn: number | null; activeAgent: number | null; hitIndex: number; hitTotal: number; hiddenSystem: number; scopeLabel: string }>()
const emit = defineEmits<{ turn: [n: number]; agent: [n: number]; next: []; prev: [] }>()

const input = ref<HTMLInputElement | null>(null)
defineExpose({ focus: () => input.value?.focus() })
const modes = Object.keys(VIEW_LABEL) as ViewMode[]

function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    if (e.shiftKey) emit('prev')
    else emit('next')
  } else if (e.key === 'Escape' && view.query) {
    e.stopPropagation()
    view.query = ''
  }
}
</script>

<template>
  <nav class="side" aria-label="目錄與篩選">
    <div>
      <label class="search">
        <span class="sr-only">搜尋對話內容</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input ref="input" v-model="view.query" type="search" placeholder="搜尋對話內容…  /" data-search @keydown="onKey" />
      </label>
      <div v-if="view.query.trim()" class="search-nav" aria-live="polite" data-search-status>
        <span v-if="hitTotal">{{ hitIndex + 1 }} / {{ hitTotal }} 個符合{{ scopeLabel }} · Enter 下一個</span>
        <span v-else>沒有符合的內容{{ scopeLabel }}</span>
        <button class="btn btn-sm" type="button" aria-label="上一個符合" :disabled="!hitTotal" @click="emit('prev')">↑</button>
        <button class="btn btn-sm" type="button" aria-label="下一個符合" :disabled="!hitTotal" @click="emit('next')">↓</button>
      </div>
    </div>
    <div>
      <h2 class="side-title">顯示</h2>
      <div class="seg" role="radiogroup" aria-label="顯示內容">
        <label v-for="m in modes" :key="m" :class="{ on: view.mode === m }"><input v-model="view.mode" type="radio" name="view-mode" :value="m" />{{ VIEW_LABEL[m] }}</label>
      </div>
      <label class="check"><input v-model="view.showTools" type="checkbox" data-toggle="tools" />顯示工具呼叫</label>
      <label class="check"><input v-model="view.showSystem" type="checkbox" data-toggle="system" />顯示系統標記 <small v-if="!view.showSystem && hiddenSystem > 0">已隱藏 {{ hiddenSystem }} 筆</small></label>
      <div style="display: flex; gap: 6px; margin-top: 10px">
        <button class="btn btn-sm" type="button" @click="setAllExpanded(true)">全部展開</button>
        <button class="btn btn-sm" type="button" @click="setAllExpanded(false)">全部收合</button>
      </div>
    </div>
    <div>
      <h2 class="side-title">使用者要求（{{ session.turns.length }}）</h2>
      <ul class="nav" data-nav="turns">
        <li v-for="t in session.turns" :key="t.n">
          <a :class="{ on: activeTurn === t.n }" :href="`#turn-${t.n}`" :aria-current="activeTurn === t.n ? 'location' : undefined" @click.prevent="emit('turn', t.n)">
            <span class="n">{{ t.time }}</span><span class="t">{{ truncate(t.request, 28) }}</span>
            <span class="dot" :class="`c-${statusClass(t.status)}`" role="img" :aria-label="statusLabel(t.status)" />
          </a>
        </li>
      </ul>
    </div>
    <div v-if="session.agents.length">
      <h2 class="side-title">Subagent（{{ session.agents.length }}）</h2>
      <ul class="nav" data-nav="agents">
        <li v-for="a in session.agents" :key="a.n">
          <a :class="{ on: activeAgent === a.n }" :href="`#agent-${a.n}`" :aria-current="activeAgent === a.n ? 'location' : undefined" @click.prevent="emit('agent', a.n)">
            <span class="n">#{{ a.n }}</span><span class="t"><RoleBadge :role="a.role" style="margin-right: 6px" />{{ a.title }}</span>
            <span class="dot" :class="`c-${statusClass(a.status)}`" role="img" :aria-label="statusLabel(a.status)" />
          </a>
        </li>
      </ul>
    </div>
    <p class="note">
      <template v-if="session.exportedAt">匯出於 {{ session.exportedAt }}。</template>已去識別化（例如 <span class="rd" title="已去識別化：email">&lt;email&gt;</span>、<span class="rd" title="已去識別化：家目錄">~</span>）；thinking 與系統提醒已略去。
    </p>
  </nav>
</template>
