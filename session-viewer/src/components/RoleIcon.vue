<script setup lang="ts">
import { roleClass } from '../lib/roles'

defineProps<{ role: string }>()
</script>

<template>
  <span class="ricon" :class="roleClass(role)" aria-hidden="true">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <template v-if="role === 'designer'">
        <path d="M12 3a9 9 0 1 0 0 18c1 0 1.5-.7 1.5-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.8.7-1.5 1.5-1.5H16a5 5 0 0 0 5-5c0-4.4-4-7.8-9-7.8z" />
        <circle cx="7.5" cy="10.5" r="1" /><circle cx="12" cy="7.5" r="1" /><circle cx="16.5" cy="10.5" r="1" />
      </template>
      <path v-else-if="role === 'pg'" d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
      <template v-else-if="role === 'researcher'"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></template>
      <path v-else-if="role === 'qa'" d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3" />
      <path v-else-if="role === 'pm'" d="M9 5h10M9 12h10M9 19h10M4 5h.01M4 12h.01M4 19h.01" />
      <template v-else><circle cx="12" cy="12" r="8" /><path d="M12 8v4l2.5 2.5" /></template>
    </svg>
  </span>
</template>
