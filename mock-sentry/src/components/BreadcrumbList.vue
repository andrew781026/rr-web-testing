<script setup lang="ts">
import type { Breadcrumb } from '../stores/events'

defineProps<{ breadcrumbs: Breadcrumb[] }>()

function formatTime(ts: string | null) {
  if (!ts) return '—'
  const d = new Date(ts)
  return `${d.toLocaleTimeString([], { hour12: false })}.${String(d.getMilliseconds()).padStart(3, '0')}`
}

/** Pick the most useful one-line description for a breadcrumb. */
function describe(b: Breadcrumb) {
  if (b.message) return b.message
  const d = b.data ?? {}
  if (d.method && d.url) return `${d.method} ${d.url}${d.status_code ? ` [${d.status_code}]` : ''}`
  if (d.from !== undefined && d.to !== undefined) return `${d.from} → ${d.to}`
  return ''
}
</script>

<template>
  <p v-if="!breadcrumbs.length" class="muted">此事件沒有 breadcrumbs。</p>
  <table v-else class="breadcrumbs">
    <thead>
      <tr><th>時間</th><th>類型</th><th>Category</th><th>等級</th><th>內容</th></tr>
    </thead>
    <tbody>
      <tr v-for="(b, i) in breadcrumbs" :key="i">
        <td class="mono">{{ formatTime(b.timestamp) }}</td>
        <td>{{ b.type }}</td>
        <td>{{ b.category ?? '—' }}</td>
        <td><span :class="['level', `level--${b.level}`]">{{ b.level }}</span></td>
        <td>
          <div>{{ describe(b) }}</div>
          <details v-if="b.data">
            <summary>data</summary>
            <pre>{{ JSON.stringify(b.data, null, 2) }}</pre>
          </details>
        </td>
      </tr>
    </tbody>
  </table>
</template>
