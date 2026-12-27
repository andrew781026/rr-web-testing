import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, tracked } from '../api'
import { matchesFilters, type EventFilters, type EventSummary } from './events'
import type { ReplaySummary } from './replays'

export interface Issue {
  id: string
  projectId: string
  /** Title of the latest event. */
  title: string
  /** The title with numbers replaced by `<n>`, the way events are grouped. */
  groupTitle: string
  /** "function · file:line" of the newest frame in the app's own code. */
  culprit: string | null
  level: string
  count: number
  /** Distinct users (or browser sessions when the app sets no user). */
  userCount: number
  firstSeen: string
  lastSeen: string
  latestEventId: string
  replayCount: number
  replayIds: string[]
  /** Events per minute over the last 12 minutes, oldest first. */
  trend: number[]
}

export interface IssueDetail extends Issue {
  events: EventSummary[]
  replays: ReplaySummary[]
}

export type IssueSort = 'lastSeen' | 'count' | 'firstSeen'

export const useIssuesStore = defineStore('issues', () => {
  const issues = ref<Issue[]>([])
  const current = ref<IssueDetail | null>(null)
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const filters = ref<EventFilters>({ query: '', level: '', project: '' })
  const sort = ref<IssueSort>('lastSeen')

  const filtered = computed(() => {
    const q = filters.value.query.trim().toLowerCase()
    const list = issues.value.filter(
      (i) => matchesFilters(i, { ...filters.value, query: '' }) && (!q || [i.title, i.groupTitle, i.culprit ?? '', i.id].some((s) => s.toLowerCase().includes(q))),
    )
    const key = sort.value
    return [...list].sort((a, b) => (key === 'count' ? b.count - a.count : key === 'firstSeen' ? b.firstSeen.localeCompare(a.firstSeen) : b.lastSeen.localeCompare(a.lastSeen)))
  })
  const levels = computed(() => [...new Set(issues.value.map((i) => i.level))].sort())
  const projects = computed(() => [...new Set(issues.value.map((i) => i.projectId))].sort())

  async function fetchIssues() {
    const data = await tracked({ loading, error }, () => api<Issue[]>('/api/issues'))
    if (data) {
      issues.value = data
      loaded.value = true
    }
  }

  async function fetchIssue(id: string, { keep = false } = {}) {
    if (!keep) current.value = null
    const data = await tracked({ loading, error }, () => api<IssueDetail>(`/api/issues/${encodeURIComponent(id)}`))
    if (data || !keep) current.value = data
  }

  return { issues, current, loaded, loading, error, filters, sort, filtered, levels, projects, fetchIssues, fetchIssue }
})
