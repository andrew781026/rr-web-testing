import { defineStore } from 'pinia'
import { withBase } from '../api'
import { ref } from 'vue'
import { useEventsStore } from './events'
import { useInsightsStore } from './insights'
import { useIssuesStore } from './issues'
import { useLogsStore } from './logs'
import { useReplaysStore } from './replays'

type ChangeKind = 'events' | 'logs' | 'replays' | 'vitals' | 'cleared'

/**
 * Live updates over Server-Sent Events (`/api/stream`).
 * On each change, refetches only the lists a page has already loaded.
 */
export const useLiveStore = defineStore('live', () => {
  const connected = ref(false)
  const lastChange = ref<string | null>(null)
  let source: EventSource | null = null

  function refresh(kind: ChangeKind) {
    const events = useEventsStore()
    const issues = useIssuesStore()
    const replays = useReplaysStore()
    const insights = useInsightsStore()
    const logs = useLogsStore()
    const all = kind === 'cleared'

    if (all || kind === 'events') {
      if (events.loaded) events.fetchEvents()
      if (issues.loaded) issues.fetchIssues()
      if (issues.current) issues.fetchIssue(issues.current.id, { keep: true })
    }
    if ((all || kind === 'logs') && logs.loaded) logs.fetchLogs()
    if ((all || kind === 'replays') && replays.loaded) replays.fetchReplays()
    if ((all || kind === 'vitals') && insights.vitalsLoaded) insights.fetchVitals()
    if (insights.statsLoaded) insights.fetchStats()
  }

  function connect() {
    if (source) return
    source = new EventSource(withBase('/api/stream'))
    source.onopen = () => (connected.value = true)
    source.onerror = () => (connected.value = false) // EventSource retries on its own
    source.onmessage = (msg) => {
      const { kind, at } = JSON.parse(msg.data) as { kind: ChangeKind; at: string }
      lastChange.value = at
      refresh(kind)
    }
  }

  return { connected, lastChange, connect }
})
