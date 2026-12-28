<script setup lang="ts">
// 標頭：標題、起訖與歷時、分支、版本、執行中的提示、四個統計數字、前後 session
import { computed } from 'vue'
import { agentStatLabel, sessionStats } from '../lib/session'
import type { Session, SessionRef } from '../types'
import SessionLink from './SessionLink.vue'

const props = defineProps<{ session: Session; warnings: string[]; hrefOf: (r: SessionRef) => string | null }>()
const emit = defineEmits<{ jump: [n: number] }>()

const stats = computed(() => sessionStats(props.session))
const running = computed(() => props.session.agents.filter((a) => a.status === 'running'))
</script>

<template>
  <header data-session-header>
    <p class="eyebrow">Claude Code session 紀錄</p>
    <h1 class="title">{{ session.title }}</h1>
    <ul class="meta">
      <li v-if="session.date || session.start"><b>{{ session.date }}</b> {{ session.start }}<template v-if="session.end"> – {{ session.end }}</template></li>
      <li>歷時 <b data-stat-duration>{{ stats.duration }}</b></li>
      <li v-if="session.branches.length">
        分支（{{ session.branches.length }}）
        <template v-for="(b, i) in session.branches" :key="i"><span v-if="i" class="arrow" aria-label="之後切換到">→</span><span class="chip mono">{{ b.name }}</span></template>
      </li>
      <li v-if="session.claudeCodeVersion">Claude Code <span class="chip mono">{{ session.claudeCodeVersion }}</span></li>
      <li v-if="session.id">Session <span class="chip mono">{{ session.id }}</span></li>
    </ul>
    <div v-if="running.length" class="notice" role="status" data-running-notice>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
      <p v-if="running.length === 1">
        <b>匯出時有 1 個 subagent 仍在執行</b>：<a :href="`#agent-${running[0].n}`" @click.prevent="emit('jump', running[0].n)">#{{ running[0].n }} {{ running[0].title }}</a>。它的回報不在這份紀錄裡，session 結束後重新匯出即可補上。
      </p>
      <p v-else>
        <b>匯出時有 {{ running.length }} 個 subagent 仍在執行</b>：<template v-for="(a, i) in running" :key="a.n"><template v-if="i">、</template><a :href="`#agent-${a.n}`" @click.prevent="emit('jump', a.n)">#{{ a.n }}</a></template>。它們的回報不在這份紀錄裡。
      </p>
    </div>
    <div v-if="warnings.length" class="notice notice-warn" role="status" data-warnings>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2l6.5 11.5h-13zM8 6.5v3.5M8 11.6v.4" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>
      <div>
        <p><b>這份紀錄有 {{ warnings.length }} 個問題</b>，其餘內容照常顯示：</p>
        <ul style="margin: 4px 0 0; padding-left: 1.2em">
          <li v-for="(w, i) in warnings" :key="i">{{ w }}</li>
        </ul>
      </div>
    </div>
    <div class="stats">
      <div class="stat" data-stat="turns"><div class="stat-n">{{ stats.turns }}</div><div class="stat-l">使用者要求</div></div>
      <div class="stat" data-stat="agents"><div class="stat-n">{{ stats.agents }}</div><div class="stat-l">{{ agentStatLabel(stats) }}</div></div>
      <div class="stat" data-stat="tools">
        <div class="stat-n">{{ stats.mainTools + stats.agentTools }}</div>
        <div class="stat-l">工具呼叫 · 主對話 {{ stats.mainTools }}，agent {{ stats.agentTools }}</div>
      </div>
      <div class="stat" data-stat="duration"><div class="stat-n">{{ stats.duration }}</div><div class="stat-l">歷時</div></div>
    </div>
    <div v-if="session.prev || session.next" class="chain" aria-label="前後 session">
      <SessionLink v-if="session.prev" :ref_="session.prev" dir="prev" :href="hrefOf(session.prev)" />
      <SessionLink v-if="session.next" :ref_="session.next" dir="next" :href="hrefOf(session.next)" />
    </div>
  </header>
</template>
