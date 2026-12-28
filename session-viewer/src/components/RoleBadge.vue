<script setup lang="ts">
import { roleClass, roleLabel } from '../lib/roles'
import { statusClass } from '../lib/roles'

defineProps<{ role: string; label?: string; status?: string }>()
</script>

<template>
  <span class="role" :class="roleClass(role)" :title="`${role}（${roleLabel(role)}）`"><span v-if="status" class="dot" :class="`c-${statusClass(status)}`" />{{ label ?? role }}</span>
</template>
