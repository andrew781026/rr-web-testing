<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ExceptionInfo, StackFrame } from '../stores/events'

const props = defineProps<{ exception: ExceptionInfo }>()

/** Library frames (node_modules, Vite deps) are hidden by default, like Sentry's "in app" view. */
const showAll = ref(false)

function isLibrary(filename: string | null) {
  return !!filename && /node_modules|\.vite\/deps/.test(filename)
}

/** The newest frame in the app's own code: where the error came from. */
const appFrame = computed(() => props.exception.frames.find((f) => f.inApp && !isLibrary(f.filename)) ?? null)
const frames = computed(() =>
  showAll.value ? props.exception.frames : props.exception.frames.filter((f) => !isLibrary(f.filename)),
)
const libraryCount = computed(() => props.exception.frames.filter((f) => isLibrary(f.filename)).length)

function shortFile(f: StackFrame) {
  return location(f.filename, f.lineno, f.colno)
}

/** Hover text: the position in the code the browser actually ran (before source mapping). */
function generatedTitle(f: StackFrame) {
  const g = f.generated
  return g ? `建置後的位置：${location(g.filename, g.lineno, g.colno)}` : undefined
}

function location(filename: string | null, lineno: number | null, colno: number | null) {
  let file = filename ?? '(unknown)'
  try {
    const url = new URL(file)
    file = url.pathname + (url.search && !url.search.startsWith('?v=') ? url.search : '')
  } catch {
    /* not a URL */
  }
  return lineno ? `${file}:${lineno}:${colno}` : file
}
</script>

<template>
  <div class="stack">
    <div class="stack__title">
      <strong>{{ exception.type ?? 'Message' }}</strong><span v-if="exception.value">: {{ exception.value }}</span>
    </div>
    <p v-if="!exception.frames.length" class="muted">沒有 stack trace。</p>
    <ol v-else class="stack__frames">
      <li v-for="(f, i) in frames" :key="i" :class="['stack__frame', { 'stack__frame--app': f === appFrame }]">
        <code>{{ f.function ?? '<anonymous>' }}</code>
        <span class="stack__file" :title="generatedTitle(f)">{{ shortFile(f) }}</span>
        <span v-if="f === appFrame" class="stack__badge">你的程式碼</span>
      </li>
    </ol>
    <button v-if="libraryCount" type="button" class="btn stack__toggle" :aria-expanded="showAll" @click="showAll = !showAll">
      {{ showAll ? `收合函式庫的 frame（${libraryCount}）` : `顯示函式庫的 frame（${libraryCount}）` }}
    </button>
  </div>
</template>
