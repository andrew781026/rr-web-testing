import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, tracked } from '../api'
import type { EventFilters } from './events'

/** A log sent with `Sentry.logger.*`. */
export interface LogEntry {
  id: string
  projectId: string
  timestamp: string
  level: string
  message: string
  traceId: string | null
  environment: string | null
  replayId: string | null
  attributes: Record<string, unknown>
  receivedAt: string
}

/** Sentry log levels, least to most severe. */
export const LOG_LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal']

/** Attributes the SDK adds to every log; the rest are the ones passed to `Sentry.logger.*`. */
export const isSdkAttribute = (key: string) => key.startsWith('sentry.')

export const useLogsStore = defineStore('logs', () => {
  const logs = ref<LogEntry[]>([])
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const filters = ref<EventFilters>({ query: '', level: '', project: '' })

  const filtered = computed(() => {
    const q = filters.value.query.trim().toLowerCase()
    return logs.value.filter(
      (l) =>
        (!q ||
          l.message.toLowerCase().includes(q) ||
          Object.entries(l.attributes).some(([k, v]) => !isSdkAttribute(k) && String(v).toLowerCase().includes(q))) &&
        (!filters.value.level || l.level === filters.value.level) &&
        (!filters.value.project || l.projectId === filters.value.project),
    )
  })
  const levels = computed(() => {
    const present = new Set(logs.value.map((l) => l.level))
    return LOG_LEVELS.filter((l) => present.has(l))
  })
  const projects = computed(() => [...new Set(logs.value.map((l) => l.projectId))].sort())

  async function fetchLogs() {
    const data = await tracked({ loading, error }, () => api<LogEntry[]>('/api/logs'))
    if (data) {
      logs.value = data
      loaded.value = true
    }
  }

  return { logs, loaded, loading, error, filters, filtered, levels, projects, fetchLogs }
})
