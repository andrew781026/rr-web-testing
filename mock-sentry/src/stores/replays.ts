import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api, tracked } from '../api'

export interface ReplaySummary {
  id: string
  projectId: string
  startedAt: string
  updatedAt: string
  durationMs: number
  segmentCount: number
  eventCount: number
  urls: string[]
  errorIds: string[]
}

export interface ReplayDetail extends ReplaySummary {
  /** rrweb events, timestamps in ms, sorted. */
  events: { type: number; timestamp: number; data: unknown }[]
}

export const useReplaysStore = defineStore('replays', () => {
  const replays = ref<ReplaySummary[]>([])
  const current = ref<ReplayDetail | null>(null)
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function fetchReplays() {
    const data = await tracked({ loading, error }, () => api<ReplaySummary[]>('/api/replays'))
    if (data) {
      replays.value = data
      loaded.value = true
    }
  }

  async function fetchReplay(id: string) {
    current.value = null
    current.value = await tracked({ loading, error }, () => api<ReplayDetail>(`/api/replays/${encodeURIComponent(id)}`))
  }

  return { replays, current, loaded, loading, error, fetchReplays, fetchReplay }
})
