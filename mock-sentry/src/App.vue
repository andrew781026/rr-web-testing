<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useLiveStore } from './stores/live'

const live = useLiveStore()
const route = useRoute()
onMounted(() => live.connect())

/**
 * Events, replays and logs are read inside an issue; their full lists stay reachable from the
 * dashboard's figures, so the main menu keeps only the top-level pages.
 */
const LINKS = [
  { to: '/', label: '儀表板', match: (p: string) => p === '/' },
  { to: '/issues', label: 'Issues', match: (p: string) => p.startsWith('/issues') || p.startsWith('/events') },
  { to: '/vitals', label: 'Web Vitals', match: (p: string) => p.startsWith('/vitals') },
]
</script>

<template>
  <header class="topbar">
    <nav class="nav" aria-label="主選單">
      <RouterLink to="/" class="nav__brand">mock-<span>sentry</span></RouterLink>
      <RouterLink
        v-for="l in LINKS"
        :key="l.to"
        :to="l.to"
        :class="['nav__link', { 'nav__link--active': l.match(route.path) }]"
        :aria-current="l.match(route.path) ? 'page' : undefined"
      >
        {{ l.label }}
      </RouterLink>
      <span :class="['live', { 'live--on': live.connected }]" data-testid="live-status">
        <span class="live__dot" aria-hidden="true" />
        {{ live.connected ? '即時更新中' : '未連線，重試中' }}
      </span>
    </nav>
  </header>
  <RouterView />
</template>
