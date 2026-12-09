<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ExceptionInfo } from '../stores/events'

const props = defineProps<{ exception: ExceptionInfo }>()

/** Library frames (node_modules, Vite deps) are hidden by default, like Sentry's "in app" view. */
const showAll = ref(false)

function isLibrary(filename: string | null) {
  return !!filename && /node_modules|\.vite\/deps/.test(filename)
}

const frames = computed(() =>
  showAll.value ? props.exception.frames : props.exception.frames.filter((f) => !isLibrary(f.filename)),
)
const hiddenCount = computed(() => props.exception.frames.length - frames.value.length)

function shortFile(filename: string | null) {
  if (!filename) return '(unknown)'
  try {
    const url = new URL(filename)
    return url.pathname + (url.search && !url.search.startsWith('?v=') ? url.search : '')
  } catch {
    return filename
  }
}
</script>

<template>
  <section class="stack">
    <div class="stack__title">
      <strong>{{ exception.type ?? 'Message' }}</strong>
      <span v-if="exception.value">：{{ exception.value }}</span>
    </div>
    <p v-if="!exception.frames.length" class="muted">沒有 stack trace。</p>
    <ol v-else class="stack__frames">
      <li v-for="(f, i) in frames" :key="i" :class="{ 'stack__frame--lib': isLibrary(f.filename) }">
        <code>{{ f.function ?? '<anonymous>' }}</code>
        <span class="muted"> at {{ shortFile(f.filename) }}<template v-if="f.lineno">:{{ f.lineno }}:{{ f.colno }}</template></span>
      </li>
    </ol>
    <button v-if="hiddenCount || showAll" type="button" class="link-button" @click="showAll = !showAll">
      {{ showAll ? '只顯示專案程式碼' : `顯示全部 frames（另有 ${hiddenCount} 個函式庫 frame）` }}
    </button>
  </section>
</template>
