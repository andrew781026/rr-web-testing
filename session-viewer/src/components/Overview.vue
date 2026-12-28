<script setup lang="ts">
// 總覽：時間軸（要求、各 agent 泳道、分支）與每個要求的表格
import { computed } from 'vue'
import { roleClass } from '../lib/roles'
import { buildTimeline } from '../lib/timeline'
import type { Session } from '../types'
import Inline from './Inline.vue'
import RoleBadge from './RoleBadge.vue'
import StatusPill from './StatusPill.vue'

const props = defineProps<{ session: Session }>()
const emit = defineEmits<{ turn: [n: number]; agent: [n: number] }>()

const timeline = computed(() => {
  try {
    return props.session.start && props.session.end ? buildTimeline(props.session) : null
  } catch {
    return null
  }
})
const agentsOf = (n: number) => {
  const nums = props.session.turns.find((t) => t.n === n)?.items.flatMap((i) => (i.kind === 'agent' ? [i.agent] : [])) ?? []
  return nums.map((x) => props.session.agents.find((a) => a.n === x)).filter((a) => !!a)
}
const ariaLabel = computed(() => {
  const s = props.session
  const sw = s.branches.slice(1).map((b, i) => `${b.from} 從 ${s.branches[i].name} 切到 ${b.name}`)
  return `時間軸：${s.start} 到 ${s.end}，${s.turns.length} 個使用者要求、${s.agents.length} 個 subagent${sw.length ? '，' + sw.join('，') : ''}`
})
</script>

<template>
  <section aria-labelledby="ov-title">
    <h2 id="ov-title" class="h2"><span>總覽</span><span>點一列或時間軸上的編號跳到該處</span></h2>
    <div v-if="timeline" class="tlx" :aria-label="ariaLabel" role="group" data-timeline>
      <div class="tlx-grid">
        <div class="lane-l">使用者要求</div>
        <div class="track">
          <a
            v-for="p in timeline.pins"
            :key="p.n"
            class="pin"
            :class="{ 'pin-first': p.left < 1, 'pin-last': p.left > 99 }"
            :href="`#turn-${p.n}`"
            :style="{ left: `${p.left}%` }"
            :aria-label="`第 ${p.n} 個要求`"
            :data-pin="p.n"
            @click.prevent="emit('turn', p.n)"
            >{{ p.n }}</a
          >
        </div>
        <template v-for="l in timeline.lanes" :key="l.n">
          <div class="lane-l"><RoleBadge :role="l.role" :label="`#${l.n}`" />{{ l.role }}</div>
          <div class="track" :data-lane="l.n">
            <button
              class="bar"
              :class="{ 'bar-open': l.open }"
              type="button"
              :style="{ left: `${l.left}%`, width: `${l.width}%`, color: `var(--${roleClass(l.role)})` }"
              :aria-label="`#${l.n} ${l.role}${l.open ? '（執行中）' : ''}`"
              @click="emit('agent', l.n)"
            />
            <span v-if="l.stopAt !== undefined" class="bar-end" :style="{ left: `${l.stopAt}%` }" aria-hidden="true" />
          </div>
        </template>
        <template v-if="timeline.branches.length">
          <div class="lane-l">分支</div>
          <div class="track">
            <span v-for="(b, i) in timeline.branches" :key="i" class="brn" :style="{ left: `${b.left}%`, width: `${b.width}%` }" :title="b.name">{{ b.name }}</span>
          </div>
        </template>
        <div />
        <div class="axis"><span v-for="(t, i) in timeline.ticks" :key="i">{{ t }}</span></div>
      </div>
    </div>
    <div class="ov-wrap">
      <table class="ov" data-overview>
        <thead>
          <tr>
            <th scope="col" style="width: 5%">#</th>
            <th scope="col" style="width: 8%">時間</th>
            <th scope="col" style="width: 50%">使用者要求 · 交辦</th>
            <th scope="col" style="width: 37%">狀態與結果</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="t in session.turns" :key="t.n" :data-overview-row="t.n">
            <td class="n">{{ t.n }}</td>
            <td class="tm">{{ t.time }}</td>
            <td>
              <a class="req" :href="`#turn-${t.n}`" @click.prevent="emit('turn', t.n)"><Inline :text="t.request" :search="false" /></a>
              <div v-if="agentsOf(t.n).length" class="row-flex">
                <RoleBadge v-for="a in agentsOf(t.n)" :key="a.n" :role="a.role" :status="a.status" :label="`#${a.n} ${a.role}`" />
              </div>
            </td>
            <td class="res">
              <StatusPill :status="t.status" />
              <div v-if="t.result" style="margin-top: 4px"><Inline :text="t.result" :search="false" /></div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

