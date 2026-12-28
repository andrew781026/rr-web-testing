<script setup lang="ts">
// 一個工具呼叫：摘要列（名稱、標題、行數或 +N −N、錯誤）＋展開後的指令與結果
import { computed, ref, watch } from 'vue'
import { diffStats, ERROR_PREVIEW_LINES, summarizeOutput } from '../lib/output'
import { toolBodyMatches } from '../lib/search'
import { countMatches } from '../lib/text'
import { view } from '../state'
import type { Tool } from '../types'
import Caret from './Caret.vue'
import CodeBlock from './CodeBlock.vue'
import Inline from './Inline.vue'

const props = withDefaults(defineProps<{ tool: Tool; initialOpen?: boolean }>(), { initialOpen: false })
// 「全部展開」之後才出現的（群組裡、抽屜裡）也跟著展開
const open = ref(props.initialOpen || (view.tick > 0 && view.expandAll))
const showAll = ref(false)

const out = computed(() => (props.tool.output === undefined ? null : summarizeOutput(props.tool.output, props.tool.error)))
const diff = computed(() => (props.tool.diff ? diffStats(props.tool.diff) : null))
const meta = computed(() => {
  const t = props.tool
  if (t.newFileLines !== undefined) return `新檔 · ${t.newFileLines} 行`
  if (diff.value) return '行'
  if (t.readLines !== undefined) return `${t.readLines} 行${open.value ? '' : ' · 已收合'}`
  if (out.value === null) return t.command !== undefined || t.error ? '無結果' : ''
  return out.value.lineCount ? `${out.value.lineCount} 行` : '無輸出'
})
const hasBody = computed(() => {
  const t = props.tool
  return t.command !== undefined || t.output !== undefined || !!t.diff || t.newFileLines !== undefined
})

// 搜尋到收合的內容時自動展開；「全部展開／收合」
watch(
  () => view.query,
  (q) => {
    if (q.trim() && toolBodyMatches(props.tool, q)) {
      open.value = true
      // 錯誤結果收合時前 14 行看得到：符合處都在其中就維持收合，否則展開全部
      const o = out.value
      const visible = o && props.tool.error && o.collapsed ? o.preview : ''
      const hidden = countMatches(props.tool.output ?? '', q) - countMatches(visible, q)
      if (hidden > 0) showAll.value = true
    }
  },
  { immediate: true },
)
watch(
  () => view.tick,
  () => {
    open.value = view.expandAll
    if (!view.expandAll) showAll.value = false
  },
)
</script>

<template>
  <div class="tool" data-tool :data-tool-name="tool.name">
    <button class="tsum" :class="{ open }" type="button" :aria-expanded="open" :disabled="!hasBody" @click="open = !open">
      <Caret />
      <span class="tname">{{ tool.name }}</span>
      <span class="ttitle"><Inline :text="tool.title" :code="false" /></span>
      <span v-if="tool.error" class="terr">錯誤</span>
      <span v-if="diff" class="diff"><span class="add">+{{ diff.add }}</span> <span class="del">−{{ diff.del }}</span></span>
      <span v-if="meta" class="tmeta">{{ meta }}</span>
    </button>
    <div v-if="open && hasBody" class="tbody">
      <template v-if="tool.command !== undefined">
        <div class="tlabel">指令</div>
        <CodeBlock :text="tool.command" label="指令" />
      </template>
      <template v-if="tool.diff">
        <div class="tlabel">差異</div>
        <CodeBlock :text="tool.diff" diff label="差異" />
      </template>
      <p v-if="tool.newFileLines !== undefined" class="empty-out">新檔 {{ tool.newFileLines }} 行（檔案內容未匯出）</p>
      <template v-if="out">
        <div v-if="tool.error && out.collapsed && !showAll" class="tlabel">
          結果（錯誤）· {{ out.lineCount }} 行，超過 20 行預設收合；錯誤輸出先顯示前 {{ ERROR_PREVIEW_LINES }} 行
        </div>
        <div v-else class="tlabel">{{ tool.error ? '結果（錯誤）' : '結果' }}</div>
        <p v-if="!out.text" class="empty-out">（無輸出）</p>
        <template v-else-if="out.collapsed && !showAll">
          <template v-if="tool.error">
            <CodeBlock :text="out.preview" error clamp label="結果" />
            <button class="btn btn-sm more" type="button" :aria-expanded="false" @click="showAll = true">顯示全部 {{ out.lineCount }} 行</button>
          </template>
          <div v-else class="collapsed">
            <span>{{ out.lineCount }} 行輸出，超過 20 行預設收合 · 最後一行：<code class="ic"><Inline :text="out.lastLine" :code="false" /></code></span>
            <button class="btn btn-sm" type="button" :aria-expanded="false" @click="showAll = true">展開</button>
          </div>
        </template>
        <template v-else>
          <CodeBlock :text="out.text" :error="tool.error" label="結果" />
          <button v-if="out.collapsed" class="btn btn-sm more" type="button" :aria-expanded="true" @click="showAll = false">收合</button>
        </template>
        <p v-if="out.truncatedFrom" class="empty-out" data-truncated>匯出時已截斷：只保留前 2000 字元（原長 {{ out.truncatedFrom }} 字元）</p>
      </template>
      <p v-else-if="tool.command !== undefined || tool.error" class="empty-out">沒有結果紀錄</p>
    </div>
  </div>
</template>
