<script setup lang="ts">
import { statusClass, statusLabel } from '../lib/roles'

defineProps<{ status: string; label?: string }>()
</script>

<template>
  <span class="st" :class="`st-${statusClass(status)}`"><span class="dot" />{{ label ?? statusLabel(status) }}</span>
</template>
