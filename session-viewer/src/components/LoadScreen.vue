<script setup lang="ts">
// 還沒開啟紀錄（或開啟失敗）時的畫面：選檔、拖放、看範例
import { ref } from 'vue'

defineProps<{ error?: string; loading?: boolean }>()
const emit = defineEmits<{ file: [file: File]; sample: [] }>()

const over = ref(false)
const picker = ref<HTMLInputElement | null>(null)
function onPick(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (f) emit('file', f)
  ;(e.target as HTMLInputElement).value = ''
}
function onDrop(e: DragEvent) {
  over.value = false
  const f = e.dataTransfer?.files?.[0]
  if (f) emit('file', f)
}
</script>

<template>
  <main class="loader" data-load-screen>
    <p class="eyebrow">Claude Code session 紀錄</p>
    <h1 class="title">Session 紀錄檢視器</h1>
    <p style="margin: 0; color: var(--muted); font-size: 14px">
      開啟 <code class="ic">docs/sessions/export-session.mjs</code> 匯出的 <code class="ic">session.json</code>，就能依時間軸檢視主對話、交辦的 subagent 與每個工具呼叫。檔案只在您的瀏覽器裡讀取，不會上傳。
    </p>
    <div v-if="error" class="notice notice-bad" role="alert" data-load-error>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2l6.5 11.5h-13zM8 6.5v3.5M8 11.6v.4" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>
      <p><b>無法開啟這份紀錄</b>：{{ error }}</p>
    </div>
    <div
      class="drop"
      :class="{ over }"
      data-drop
      @dragover.prevent="over = true"
      @dragleave="over = false"
      @drop.prevent="onDrop"
    >
      <p>{{ loading ? '讀取中…' : '把 session.json 拖到這裡，或' }}</p>
      <div class="row">
        <button class="btn btn-primary" type="button" @click="picker?.click()">選擇 session.json</button>
        <button class="btn" type="button" data-sample @click="emit('sample')">看範例</button>
      </div>
      <input ref="picker" class="sr-only" type="file" accept=".json,application/json" aria-label="選擇 session.json" data-file-input tabindex="-1" @change="onPick" />
    </div>
    <p class="note" style="margin-top: 16px">還沒有匯出檔？在 repo 根目錄執行：</p>
    <pre>node docs/sessions/export-session.mjs --latest --title &lt;主題&gt;</pre>
    <p class="note">輸出資料夾裡的 <code class="ic">session.json</code> 就是要開啟的檔案；也可以用網址參數 <code class="ic">?src=&lt;同網站的 session.json 路徑&gt;</code> 直接開啟。</p>
  </main>
</template>
