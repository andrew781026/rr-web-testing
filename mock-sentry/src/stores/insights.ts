import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api, tracked } from '../api'
import type { Issue } from './issues'

export type VitalName = 'lcp' | 'inp' | 'cls' | 'fcp' | 'ttfb'
export type Rating = 'good' | 'needs-improvement' | 'poor'

export interface VitalDefinition {
  label: string
  unit: string
  thresholds: [number, number]
}

export interface VitalsData {
  definitions: Record<VitalName, VitalDefinition>
  pages: { page: string; vitals: Partial<Record<VitalName, { p75: number; count: number; rating: Rating }>> }[]
  samples: { projectId: string; name: VitalName; value: number; page: string; timestamp: string }[]
}

export interface Stats {
  eventCount: number
  issueCount: number
  replayCount: number
  vitalSampleCount: number
  logCount: number
  byLevel: Record<string, number>
  timeline: { minute: string; count: number }[]
  recentEventCount: number
  errorIssueCount: number
  latestErrorAt: string | null
  longestReplayMs: number
  /** Every project that has sent anything, whatever the filter. */
  projects: string[]
  topIssues: Issue[]
}

/** Dashboard stats and Web Vitals: both are server-side aggregates. */
export const useInsightsStore = defineStore('insights', () => {
  const stats = ref<Stats | null>(null)
  const vitals = ref<VitalsData | null>(null)
  const statsLoaded = ref(false)
  const vitalsLoaded = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)
  /** Dashboard project filter ('' = all projects); kept here so live updates refetch the same scope. */
  const project = ref('')

  async function fetchStats() {
    const query = project.value ? `?project=${encodeURIComponent(project.value)}` : ''
    const data = await tracked({ loading, error }, () => api<Stats>(`/api/stats${query}`))
    if (data) {
      stats.value = data
      statsLoaded.value = true
    }
  }

  async function fetchVitals() {
    const data = await tracked({ loading, error }, () => api<VitalsData>('/api/vitals'))
    if (data) {
      vitals.value = data
      vitalsLoaded.value = true
    }
  }

  return { stats, vitals, statsLoaded, vitalsLoaded, loading, error, project, fetchStats, fetchVitals }
})
