<script setup lang="ts">
// 行內文字：`程式碼`、去識別化的值（.rd，滑過顯示類別）與搜尋標示（<mark data-hit>）。
// 一律以文字節點輸出（Vue 會跳脫），紀錄裡的 HTML 不會被執行。
import { computed } from 'vue'
import { highlight, REDACT_LABEL, splitRedactions, tokenize, type Segment } from '../lib/text'
import { view } from '../state'

const props = withDefaults(defineProps<{ text: string; code?: boolean; search?: boolean }>(), { code: true, search: true })

const segments = computed(() => {
  const segs: Segment[] = props.code ? tokenize(props.text) : splitRedactions(props.text)
  const q = props.search ? view.query : ''
  return segs.map((s) => ({ ...s, pieces: highlight(s.value, q), title: s.type === 'redacted' ? REDACT_LABEL[s.kind] : '' }))
})
</script>

<template>
  <template v-for="(s, i) in segments" :key="i">
    <code v-if="s.type === 'code'" class="ic"><template v-for="(p, j) in s.pieces" :key="j"><mark v-if="p.hit" data-hit>{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></code>
    <span v-else-if="s.type === 'redacted'" class="rd" :title="s.title"><template v-for="(p, j) in s.pieces" :key="j"><mark v-if="p.hit" data-hit>{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
    <template v-else><template v-for="(p, j) in s.pieces" :key="j"><mark v-if="p.hit" data-hit>{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></template>
  </template>
</template>
