<script setup lang="ts">
// 主對話裡的一個項目：使用者、Claude、工具呼叫、agent 卡片、各種標記
import type { Agent, Item, ToolGroup } from '../types'
import AgentCard from './AgentCard.vue'
import Blocks from './Blocks.vue'
import Inline from './Inline.vue'
import ToolCall from './ToolCall.vue'
import ToolGroupView from './ToolGroupView.vue'

defineProps<{ item: Item | ToolGroup; agents: Map<number, Agent> }>()
const emit = defineEmits<{ open: [n: number, trigger: HTMLElement]; jump: [n: number] }>()
</script>

<template>
  <div v-if="item.kind === 'user'" class="user" data-item="user">
    <div class="who"><span class="av av-u" aria-hidden="true">你</span><span>使用者</span><time>{{ item.time }}</time></div>
    <div class="bubble"><Inline :text="item.text" /></div>
  </div>
  <div v-else-if="item.kind === 'assistant'" class="asst" data-item="assistant">
    <div class="who"><span class="av" aria-hidden="true">C</span><span>Claude</span><time>{{ item.time }}</time></div>
    <div class="body"><Blocks :text="item.text" /></div>
  </div>
  <ToolCall v-else-if="item.kind === 'tool'" :tool="item" />
  <ToolGroupView v-else-if="item.kind === 'tools'" :group="item" />
  <template v-else-if="item.kind === 'agent'">
    <AgentCard v-if="agents.get(item.agent)" :agent="agents.get(item.agent)!" @open="(n, el) => emit('open', n, el)" />
    <div v-else class="marker marker-bad" data-item="missing-agent">找不到 agent #{{ item.agent }} 的紀錄</div>
  </template>
  <div v-else-if="item.kind === 'missing-agent'" class="marker marker-bad" data-item="missing-agent">
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2l6.5 11.5h-13zM8 6.5v3.5M8 11.6v.4" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>
    <span>交辦「<Inline :text="item.description" />」，但匯出時找不到它的 subagent 紀錄</span><time v-if="item.time">{{ item.time }}</time>
  </div>
  <div v-else-if="item.kind === 'notify'" class="notify" data-item="notify">
    <span><Inline :text="item.text" /><template v-if="item.time"> · {{ item.time }}</template></span>
  </div>
  <div v-else-if="item.kind === 'system'" class="sysmark" data-item="system"><b>系統</b><span><Inline :text="item.text" :code="false" /></span></div>
  <div v-else-if="item.kind === 'marker'" class="marker" :class="{ 'marker-warn': item.icon === 'stop' || item.icon === 'interrupt' }" :data-item="`marker-${item.icon}`">
    <svg v-if="item.icon === 'send'" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M14 8H4M8 4L4 8l4 4" fill="none" stroke="currentColor" stroke-width="1.6" /></svg>
    <svg v-else-if="item.icon === 'done'" class="c-done" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="1.8" /></svg>
    <svg v-else-if="item.icon === 'stop'" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor" /></svg>
    <svg v-else-if="item.icon === 'interrupt'" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="3" width="3" height="10" fill="currentColor" /><rect x="9" y="3" width="3" height="10" fill="currentColor" /></svg>
    <svg v-else width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3h3v4H4zM9 3h3v4H9z" fill="currentColor" /></svg>
    <span>
      <Inline v-if="item.prefix" :text="item.prefix" />
      <a v-if="item.agent !== undefined" :href="`#agent-${item.agent}`" @click.prevent="emit('jump', item.agent)">#{{ item.agent }} {{ agents.get(item.agent)?.title ?? '（找不到 agent）' }}</a>
      <Inline v-if="item.suffix" :text="item.suffix" />
      <span v-if="item.command" class="cmd">{{ item.command }}</span>
    </span>
    <time v-if="item.time">{{ item.time }}</time>
  </div>
</template>
