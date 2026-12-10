<script setup lang="ts">
import { onMounted } from 'vue'
import { useLiveStore } from './stores/live'

const live = useLiveStore()
onMounted(() => live.connect())

const LINKS = [
  { to: '/', label: '儀表板' },
  { to: '/events', label: '事件' },
  { to: '/issues', label: 'Issues' },
  { to: '/replays', label: 'Replays' },
  { to: '/logs', label: '日誌' },
  { to: '/vitals', label: 'Web Vitals' },
]
</script>

<template>
  <nav class="nav">
    <RouterLink to="/" class="nav__brand">mock-<span>sentry</span></RouterLink>
    <RouterLink v-for="l in LINKS" :key="l.to" :to="l.to" class="nav__link" :exact-active-class="l.to === '/' ? 'nav__link--active' : ''" :active-class="l.to === '/' ? '' : 'nav__link--active'">
      {{ l.label }}
    </RouterLink>
    <span :class="['live', { 'live--on': live.connected }]" data-testid="live-status">
      <span class="live__dot" aria-hidden="true" />
      {{ live.connected ? '即時更新中' : '未連線' }}
    </span>
  </nav>
  <RouterView />
</template>
