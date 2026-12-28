<script setup lang="ts">
// 深色程式碼區塊：指令、工具結果、Edit 的差異；右上角可複製
import { computed, onBeforeUnmount, ref } from 'vue'
import { parseDiff } from '../lib/output'
import Inline from './Inline.vue'

const props = withDefaults(defineProps<{ text: string; diff?: boolean; error?: boolean; clamp?: boolean; label?: string }>(), {
  diff: false,
  error: false,
  clamp: false,
  label: '程式碼',
})

const lines = computed(() =>
  props.diff ? parseDiff(props.text).map((l) => ({ cls: l.type === 'add' ? 'al' : l.type === 'del' ? 'dl' : '', text: l.text })) : null,
)

const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
async function copy() {
  try {
    await navigator.clipboard.writeText(props.text)
    copied.value = true
    clearTimeout(timer)
    timer = setTimeout(() => (copied.value = false), 1500)
  } catch {
    /* 瀏覽器不允許時不做事 */
  }
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="code" :class="{ err: error, clamp }">
    <pre v-if="lines"><template v-for="(l, i) in lines" :key="i"><span :class="l.cls"><Inline :text="l.text" :code="false" /></span>{{ i < lines.length - 1 ? '\n' : '' }}</template></pre>
    <pre v-else><Inline :text="text" :code="false" /></pre>
    <button class="copy" type="button" :aria-label="`複製${label}`" @click="copy">{{ copied ? '已複製' : '複製' }}</button>
  </div>
</template>
