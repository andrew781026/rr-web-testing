<script setup lang="ts">
import type { Rating } from '../stores/insights'

defineProps<{ rating: Rating }>()

/** Status is never color alone: each rating carries an icon and a label. */
const LABELS: Record<Rating, { icon: string; text: string }> = {
  good: { icon: '✓', text: '良好' },
  'needs-improvement': { icon: '!', text: '待改善' },
  poor: { icon: '✕', text: '不佳' },
}
</script>

<template>
  <span :class="['rating', `rating--${rating}`]">
    <span aria-hidden="true">{{ LABELS[rating].icon }}</span>
    {{ LABELS[rating].text }}
  </span>
</template>
