<script setup lang="ts">
import { computed, ref } from 'vue'

/** Single-series column chart: events per minute. No legend (one series); the heading names it. */
const props = defineProps<{ points: { minute: string; count: number }[] }>()

const W = 640
const H = 180
const PAD = { top: 16, right: 12, bottom: 26, left: 32 }
const plotW = W - PAD.left - PAD.right
const plotH = H - PAD.top - PAD.bottom

const max = computed(() => Math.max(1, ...props.points.map((p) => p.count)))
const slot = computed(() => plotW / Math.max(1, props.points.length))
/** Bars are capped at 24px and keep a ≥2px surface gap between neighbours. */
const barW = computed(() => Math.min(24, slot.value - 2))

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/** Column with a 4px rounded data end and a square baseline. */
function barPath(i: number, count: number) {
  const h = (count / max.value) * plotH
  const x = PAD.left + i * slot.value + (slot.value - barW.value) / 2
  const y = PAD.top + plotH - h
  const r = Math.min(4, h, barW.value / 2)
  const w = barW.value
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`
}

const hover = ref<number | null>(null)
const tooltip = computed(() => {
  if (hover.value == null) return null
  const p = props.points[hover.value]
  const x = PAD.left + (hover.value + 0.5) * slot.value
  return { left: `${(x / W) * 100}%`, text: `${timeLabel(p.minute)}　${p.count} 個事件` }
})
</script>

<template>
  <figure class="chart">
    <div class="chart__plot">
      <svg :viewBox="`0 0 ${W} ${H}`" role="img" aria-label="近 30 分鐘每分鐘事件數" @mouseleave="hover = null">
        <!-- recessive axis: baseline + max gridline -->
        <line :x1="PAD.left" :x2="W - PAD.right" :y1="PAD.top" :y2="PAD.top" class="chart__grid" />
        <line :x1="PAD.left" :x2="W - PAD.right" :y1="PAD.top + plotH" :y2="PAD.top + plotH" class="chart__axis" />
        <text :x="PAD.left - 6" :y="PAD.top + 4" text-anchor="end" class="chart__tick">{{ max }}</text>
        <text :x="PAD.left - 6" :y="PAD.top + plotH + 4" text-anchor="end" class="chart__tick">0</text>

        <template v-for="(p, i) in points" :key="p.minute">
          <path v-if="p.count" :d="barPath(i, p.count)" :class="['chart__bar', { 'chart__bar--hover': hover === i, 'chart__bar--latest': i === points.length - 1 }]" />
          <!-- hit target: the full column, wider than the mark -->
          <rect
            :x="PAD.left + i * slot"
            :y="PAD.top"
            :width="slot"
            :height="plotH"
            fill="transparent"
            @mouseenter="hover = i"
          />
        </template>

        <text
          v-for="i in [0, Math.floor(points.length / 2), points.length - 1]"
          :key="`x${i}`"
          :x="i === 0 ? PAD.left : i === points.length - 1 ? W - PAD.right : PAD.left + (i + 0.5) * slot"
          :y="H - 8"
          :text-anchor="i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'"
          class="chart__tick"
        >
          {{ points[i] ? timeLabel(points[i].minute) : '' }}
        </text>
      </svg>
      <div v-if="tooltip" class="chart__tooltip" :style="{ left: tooltip.left }">{{ tooltip.text }}</div>
    </div>
    <details class="chart__table">
      <summary>表格檢視</summary>
      <table class="data-table">
        <thead><tr><th>時間</th><th>事件數</th></tr></thead>
        <tbody>
          <tr v-for="p in points.filter((x) => x.count)" :key="p.minute">
            <td>{{ timeLabel(p.minute) }}</td><td>{{ p.count }}</td>
          </tr>
        </tbody>
      </table>
    </details>
  </figure>
</template>
