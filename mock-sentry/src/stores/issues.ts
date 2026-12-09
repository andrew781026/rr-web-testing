import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, tracked } from '../api'
import { matchesFilters, type EventFilters, type EventSummary } from './events'

export interface Issue {
  id: string
  projectId: string
  title: string
  level: string
  count: number
  firstSeen: string
  lastSeen: string
  latestEventId: string
  replayCount: number
}

export interface IssueDetail extends Issue {
  events: EventSummary[]
}

export const useIssuesStore = defineStore('issues', () => {
  const issues = ref<Issue[]>([])
  const current = ref<IssueDetail | null>(null)
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const filters = ref<EventFilters>({ query: '', level: '', project: '' })

  const filtered = computed(() => issues.value.filter((i) => matchesFilters(i, filters.value)))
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

  return { issues, current, loaded, loading, error, filters, filtered, levels, projects, fetchIssues, fetchIssue }
})
