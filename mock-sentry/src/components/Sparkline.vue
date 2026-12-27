<script setup lang="ts">
import { computed } from 'vue'

/** A row of tiny bars, one per minute, newest (accent) on the right. */
const props = defineProps<{ values: number[]; label: string }>()
const max = computed(() => Math.max(1, ...props.values))
</script>

<template>
  <div class="spark" role="img" :aria-label="label">
    <span v-for="(v, i) in values" :key="i" :style="{ height: v ? `${Math.round((v / max) * 100)}%` : '2px' }" />
  </div>
</template>
