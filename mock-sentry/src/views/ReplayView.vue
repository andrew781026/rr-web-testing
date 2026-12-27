<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { formatDate, formatDuration } from '../api'
import ReplayPlayer from '../components/ReplayPlayer.vue'
import { useEventsStore } from '../stores/events'
import { useReplaysStore } from '../stores/replays'

const props = defineProps<{ id: string }>()
const store = useReplaysStore()
const events = useEventsStore()

watch(() => props.id, (id) => store.fetchReplay(id), { immediate: true })
onMounted(() => events.fetchEvents())

/** Errors captured during this replay (linked by the SDK through `tags.replayId`). */
const relatedEvents = computed(() => events.events.filter((e) => e.replayId === props.id))
/** rrweb needs a full snapshot (type 2) to render anything. */
const playable = computed(() => store.current?.events.some((e) => e.type === 2) ?? false)
</script>

<template>
  <main class="page">
    <nav class="crumb-nav" aria-label="位置"><RouterLink to="/replays">Session Replays</RouterLink><span aria-hidden="true">/</span><span>播放</span></nav>

    <p v-if="store.error" class="error">{{ store.error }}</p>
    <p v-else-if="!store.current" class="muted">載入中…</p>

    <template v-else>
      <header class="page__title">
        <h1>Session Replay</h1>
        <ul class="tags">
          <li class="tag"><span class="tag__k">Replay ID</span><span class="tag__v">{{ store.current.id }}</span></li>
          <li class="tag"><span class="tag__k">開始</span><span class="tag__v">{{ formatDate(store.current.startedAt) }}</span></li>
          <li class="tag"><span class="tag__k">長度</span><span class="tag__v">{{ formatDuration(store.current.durationMs) }}（{{ store.current.segmentCount }} 個片段）</span></li>
          <li class="tag"><span class="tag__k">頁面</span><span class="tag__v">{{ store.current.urls.join('、') || '—' }}</span></li>
        </ul>
      </header>

      <section class="replay-stage" aria-label="播放器">
        <ReplayPlayer v-if="playable" :key="store.current.id" :events="store.current.events" />
        <p v-else class="muted" style="padding: 20px">這個 replay 還沒有完整的畫面快照，無法播放。</p>
      </section>

      <section class="card">
      <h2>這段期間的事件（{{ relatedEvents.length }}）</h2>
      <p v-if="!relatedEvents.length" class="muted">沒有關聯的事件。</p>
      <ul v-else class="related">
        <li v-for="e in relatedEvents" :key="e.id">
          <span :class="['level', `level--${e.level}`]">{{ e.level }}</span>
          <RouterLink :to="{ name: 'event', params: { id: e.id } }">{{ e.title }}</RouterLink>
          <span class="muted">{{ formatDate(e.timestamp) }}</span>
        </li>
      </ul>
      </section>
    </template>
  </main>
</template>
