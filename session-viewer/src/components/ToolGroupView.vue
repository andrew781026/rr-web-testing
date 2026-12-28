<script setup lang="ts">
// 連續的多個工具呼叫合成一列；展開後列出每一個
import { computed, ref, watch } from 'vue'
import { groupErrors, groupNames } from '../lib/session'
import { groupMatches } from '../lib/search'
import { view } from '../state'
import type { ToolGroup } from '../types'
import Caret from './Caret.vue'
import ToolCall from './ToolCall.vue'

const props = defineProps<{ group: ToolGroup }>()
const open = ref(view.tick > 0 && view.expandAll)
const errors = computed(() => groupErrors(props.group))

watch(
  () => view.query,
  (q) => {
    if (groupMatches(props.group, q)) open.value = true
  },
  { immediate: true },
)
watch(
  () => view.tick,
  () => (open.value = view.expandAll),
)
</script>

<template>
  <div class="tool" data-tool-group>
    <button class="tsum" :class="{ open }" type="button" :aria-expanded="open" @click="open = !open">
      <Caret />
      <span class="tname">{{ group.tools.length }} 個工具呼叫</span>
      <span class="ttitle">{{ groupNames(group).join('、') }}</span>
      <span v-if="errors" class="terr">{{ errors }} 個錯誤</span>
    </button>
    <div v-if="open" class="tbody">
      <ToolCall v-for="(t, i) in group.tools" :key="i" :tool="t" />
    </div>
  </div>
</template>
