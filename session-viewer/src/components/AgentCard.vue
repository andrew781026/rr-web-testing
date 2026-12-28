<script setup lang="ts">
// 主對話裡交辦 subagent 的卡片：prompt（預設收合）、SendMessage、回報與狀態
import { computed, ref, watch } from 'vue'
import { agentDuration } from '../lib/session'
import { agentStepsMatch, threadMatches } from '../lib/search'
import { charCount, countMatches } from '../lib/text'
import { view } from '../state'
import type { Agent } from '../types'
import Blocks from './Blocks.vue'
import Caret from './Caret.vue'
import Inline from './Inline.vue'
import RoleBadge from './RoleBadge.vue'
import RoleIcon from './RoleIcon.vue'
import StatusPill from './StatusPill.vue'

const props = defineProps<{ agent: Agent }>()
const emit = defineEmits<{ open: [n: number, trigger: HTMLElement] }>()

const promptOpen = ref(view.tick > 0 && view.expandAll)
const cardClass = computed(() => ({ running: 'card-running', stopped: 'card-stopped', failed: 'card-failed' })[props.agent.status as string] ?? '')
const lastStep = computed(() => {
  const times = [...props.agent.steps.map((s) => ('time' in s ? s.time : '')), ...props.agent.thread.map((t) => t.time), props.agent.end ?? '']
  return times.filter(Boolean).sort().pop() ?? ''
})
const waiting = computed(() => props.agent.status === 'running' && !props.agent.thread.some((t) => t.kind === 'report'))
const hiddenHits = computed(() => (view.query.trim() && agentStepsMatch(props.agent, view.query) && !threadMatches(props.agent.thread, view.query) && countMatches(props.agent.prompt, view.query) === 0 ? true : false))

watch(
  () => view.query,
  (q) => {
    if (q.trim() && countMatches(props.agent.prompt, q) > 0) promptOpen.value = true
  },
  { immediate: true },
)
watch(
  () => view.tick,
  () => (promptOpen.value = view.expandAll),
)

function openDrawer(e: MouseEvent) {
  emit('open', props.agent.n, e.currentTarget as HTMLElement)
}
</script>

<template>
  <article :id="`agent-${agent.n}`" class="card" :class="cardClass" :data-agent="agent.n" :aria-labelledby="`a${agent.n}`">
    <div class="card-head">
      <RoleIcon :role="agent.role" />
      <div style="min-width: 0">
        <div class="kicker">交辦 subagent #{{ agent.n }} <RoleBadge :role="agent.role" /></div>
        <h3 :id="`a${agent.n}`" class="card-title"><Inline :text="agent.title" /></h3>
      </div>
      <StatusPill :status="agent.status" />
    </div>
    <div class="card-meta">
      <span v-if="agent.background">背景執行</span>
      <span v-if="agentDuration(agent)">{{ agentDuration(agent) }}</span>
      <span>{{ agent.toolCount }} 個工具呼叫</span>
    </div>
    <div class="sec">
      <button class="fold" type="button" :aria-expanded="promptOpen" @click="promptOpen = !promptOpen">
        <Caret />交辦的 prompt<span class="sub">{{ charCount(agent.prompt) }} 字</span>
      </button>
      <div v-if="promptOpen" class="task prompt"><Blocks :text="agent.prompt || '（沒有 prompt）'" /></div>
    </div>
    <div v-if="waiting" class="sec">
      <div class="waiting"><StatusPill status="running" label="尚未回報" />匯出時這個 agent 仍在執行</div>
    </div>
    <div v-if="agent.thread.length" class="sec">
      <ol class="thread">
        <li v-for="(t, i) in agent.thread" :key="i" :data-thread="t.kind">
          <template v-if="t.kind === 'message'">
            <svg class="ticon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h10M8 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" /></svg>
            <div class="tl">主 agent 追加訊息（SendMessage）<q v-if="t.quote">{{ t.quote }}</q><time>{{ t.time }}</time></div>
            <div class="prose" style="font-size: 14px"><Blocks :text="t.text" /></div>
          </template>
          <template v-else-if="t.kind === 'report'">
            <svg v-if="!t.incomplete" class="ticon c-done" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="1.8" /></svg>
            <svg v-else class="ticon c-failed" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.8" /></svg>
            <div class="tl">{{ t.incomplete ? '回報（未完成）' : '回報（SubagentHandback）' }}<time>{{ t.time }}</time></div>
            <div class="report"><Blocks :text="t.text" /></div>
          </template>
          <template v-else>
            <svg class="ticon c-stop" viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor" /></svg>
            <div class="tl">使用者要求停止<time>{{ t.time }}</time></div>
            <div class="prose" style="font-size: 14px"><Blocks :text="t.text" /></div>
          </template>
        </li>
      </ol>
    </div>
    <div class="card-foot">
      <p class="note">{{ lastStep ? `最後一步 ${lastStep}` : '' }}<template v-if="hiddenHits"> · 完整過程裡有符合的內容</template></p>
      <button class="btn btn-sm" type="button" data-open-drawer @click="openDrawer">開啟完整過程（{{ agent.steps.length }} 筆）</button>
    </div>
  </article>
</template>
