<script setup lang="ts">
// 回報、prompt 等多段文字：段落、清單、小標、表格（見 lib/text.ts 的 parseBlocks）
import { computed } from 'vue'
import { parseBlocks } from '../lib/text'
import Inline from './Inline.vue'

const props = defineProps<{ text: string }>()
const blocks = computed(() => parseBlocks(props.text))
</script>

<template>
  <template v-for="(b, i) in blocks" :key="i">
    <h4 v-if="b.type === 'h'"><Inline :text="b.text" /></h4>
    <ul v-else-if="b.type === 'ul'">
      <li v-for="(it, j) in b.items" :key="j"><Inline :text="it" /></li>
    </ul>
    <div v-else-if="b.type === 'table'" class="mini-wrap">
      <table class="mini">
        <thead>
          <tr><th v-for="(h, j) in b.head" :key="j" scope="col"><Inline :text="h" /></th></tr>
        </thead>
        <tbody>
          <tr v-for="(r, j) in b.rows" :key="j"><td v-for="(c, k) in r" :key="k"><Inline :text="c" /></td></tr>
        </tbody>
      </table>
    </div>
    <p v-else><Inline :text="b.text" /></p>
  </template>
</template>
