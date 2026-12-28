<script setup lang="ts">
// 前後 session（/clear 前後）的連結；沒有可開啟的位置時顯示成不能點的標籤
import type { SessionRef } from '../types'

defineProps<{ ref_: SessionRef; dir: 'prev' | 'next'; href: string | null; label?: string }>()
</script>

<template>
  <component
    :is="href ? 'a' : 'span'"
    class="sess"
    :class="{ 'sess-off': !href }"
    :href="href ?? undefined"
    :title="href ? undefined : '這段 session 沒有一起匯出，無法直接開啟'"
    :data-session-link="dir"
  >
    <svg v-if="dir === 'prev'" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
    {{ label ?? (dir === 'prev' ? '上一段（/clear 前）' : '下一段（/clear 後）') }}<b>{{ ref_.title }}</b><span class="mono" style="font-size: 12px">{{ ref_.id }}</span>
    <svg v-if="dir === 'next'" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
  </component>
</template>
