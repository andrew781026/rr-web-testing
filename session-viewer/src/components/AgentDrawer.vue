<script setup lang="ts">
// 「開啟完整過程」的抽屜：agent 的 prompt、每一步、收到的 SendMessage 與最後的回報
import { computed, nextTick, onMounted, ref } from 'vue'
import { agentDuration, groupTools } from '../lib/session'
import { roleLabel } from '../lib/roles'
import type { Agent } from '../types'
import Blocks from './Blocks.vue'
import Inline from './Inline.vue'
import RoleBadge from './RoleBadge.vue'
import StatusPill from './StatusPill.vue'
import ToolCall from './ToolCall.vue'
import ToolGroupView from './ToolGroupView.vue'

const props = defineProps<{ agent: Agent }>()
const emit = defineEmits<{ close: []; back: [] }>()

const steps = computed(() => groupTools(props.agent.steps))
const panel = ref<HTMLElement | null>(null)
const closeBtn = ref<HTMLButtonElement | null>(null)
const body = ref<HTMLElement | null>(null)
defineExpose({ body })

onMounted(() => nextTick(() => closeBtn.value?.focus()))

// 焦點留在抽屜裡
function trap(e: KeyboardEvent) {
  if (e.key !== 'Tab' || !panel.value) return
  const els = [...panel.value.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input, [tabindex]:not([tabindex="-1"])')]
  if (!els.length) return
  const first = els[0]
  const last = els[els.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}
</script>

<template>
  <div class="scrim" data-scrim aria-hidden="true" @click="emit('close')" />
  <aside ref="panel" class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" :data-drawer="agent.n" @keydown="trap">
    <div class="dbar">
      <h2 id="drawer-title">#{{ agent.n }} {{ agent.title }} · 完整過程</h2>
      <button class="btn btn-sm" type="button" @click="emit('back')">回到卡片</button>
      <button ref="closeBtn" class="btn btn-sm" type="button" aria-label="關閉（Esc）" @click="emit('close')">關閉 <kbd>Esc</kbd></button>
    </div>
    <div ref="body" class="dbody">
      <div class="crumbs">
        <button class="link-btn" type="button" @click="emit('back')">主對話</button><span aria-hidden="true">›</span><span>#{{ agent.n }} {{ agent.title }}</span>
      </div>
      <div class="ahead">
        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap">
          <RoleBadge :role="agent.role" /><span class="rdesc">{{ roleLabel(agent.role) }}</span><StatusPill :status="agent.status" />
        </div>
        <h3><Inline :text="agent.title" /></h3>
        <ul class="meta">
          <li v-if="agentDuration(agent)"><b>{{ agentDuration(agent) }}</b></li>
          <li v-if="agent.model">模型 <span class="chip mono">{{ agent.model }}</span></li>
          <li v-if="agent.background">背景執行</li>
          <li v-if="agent.agentId">Agent <span class="chip mono">{{ agent.agentId }}</span></li>
        </ul>
      </div>

      <div class="lbl">交辦的 prompt</div>
      <div class="task"><Blocks :text="agent.prompt || '（沒有 prompt）'" /></div>

      <p v-if="!steps.length" class="note">這個 agent 沒有任何步驟紀錄。</p>
      <template v-for="(s, i) in steps" :key="i">
        <div v-if="s.kind === 'text'" data-step="text">
          <div class="who"><span class="av" :class="{ 'av-pg': agent.role === 'pg' }" aria-hidden="true">#{{ agent.n }}</span><span>#{{ agent.n }} {{ agent.role }}</span><time>{{ s.time }}</time></div>
          <div class="prose" style="font-size: 14px"><Blocks :text="s.text" /></div>
        </div>
        <div v-else-if="s.kind === 'message'" data-step="message">
          <div class="who"><span class="av av-m" aria-hidden="true">主</span><span>主 agent 傳來訊息（SendMessage）</span><time>{{ s.time }}</time></div>
          <div class="msg"><Blocks :text="s.text" /></div>
        </div>
        <div v-else-if="s.kind === 'report'" data-step="report">
          <div class="lbl" style="margin: 4px 0 6px">回報給主 agent（SubagentHandback）· {{ s.time }}</div>
          <div class="report" style="background: var(--surface)"><Blocks :text="s.text" /></div>
        </div>
        <ToolGroupView v-else-if="s.kind === 'tools'" :group="s" />
        <ToolCall v-else :tool="s" />
      </template>
    </div>
  </aside>
</template>
