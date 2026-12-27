import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, tracked } from '../api'

export interface Breadcrumb {
  timestamp: string | null
  type: string
  category: string | null
  level: string
  message: string | null
  data: Record<string, unknown> | null
}

export interface StackFrame {
  function: string | null
  filename: string | null
  lineno: number | null
  colno: number | null
  inApp: boolean
  /** Where the browser reported the frame, when the server mapped it back with a source map. */
  generated?: { filename: string | null; lineno: number | null; colno: number | null; function?: string | null }
}

export interface ExceptionInfo {
  type: string | null
  value: string | null
  frames: StackFrame[]
}

export interface EventSummary {
  id: string
  projectId: string
  issueId: string
  title: string
  level: string
  platform: string | null
  environment: string | null
  url: string | null
  replayId: string | null
  timestamp: string
  receivedAt: string
  breadcrumbCount: number
}

export interface EventDetail extends Omit<EventSummary, 'breadcrumbCount'> {
  exceptions: ExceptionInfo[]
  breadcrumbs: Breadcrumb[]
  replayAvailable: boolean
  raw: unknown
}

export interface EventFilters {
  query: string
  level: string
  project: string
}

/** Shared search/filter logic for anything with a title, level and project. */
export function matchesFilters(item: { title: string; level: string; projectId: string; id?: string }, f: EventFilters) {
  const q = f.query.trim().toLowerCase()
  return (
    (!q || item.title.toLowerCase().includes(q) || item.id?.toLowerCase().includes(q)) &&
    (!f.level || item.level === f.level) &&
    (!f.project || item.projectId === f.project)
  )
}

export const useEventsStore = defineStore('events', () => {
  const events = ref<EventSummary[]>([])
  const current = ref<EventDetail | null>(null)
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const filters = ref<EventFilters>({ query: '', level: '', project: '' })

  const filtered = computed(() => events.value.filter((e) => matchesFilters(e, filters.value)))
  const levels = computed(() => [...new Set(events.value.map((e) => e.level))].sort())
  const projects = computed(() => [...new Set(events.value.map((e) => e.projectId))].sort())

  async function fetchEvents() {
    const data = await tracked({ loading, error }, () => api<EventSummary[]>('/api/events'))
    if (data) {
      events.value = data
      loaded.value = true
    }
  }

  async function fetchEvent(id: string) {
    current.value = null
    current.value = await tracked({ loading, error }, () => api<EventDetail>(`/api/events/${encodeURIComponent(id)}`))
  }

  /** Clears every event, log, replay and Web Vitals sample on the server (and on disk). */
  async function clearAll() {
    await tracked({ loading, error }, () => api('/api/events', { method: 'DELETE' }))
    events.value = []
  }

  return { events, current, loaded, loading, error, filters, filtered, levels, projects, fetchEvents, fetchEvent, clearAll }
})
