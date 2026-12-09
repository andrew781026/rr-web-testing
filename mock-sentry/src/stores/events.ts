import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface Breadcrumb {
  timestamp: string | null
  type: string
  category: string | null
  level: string
  message: string | null
  data: Record<string, unknown> | null
}

export interface EventSummary {
  id: string
  projectId: string
  title: string
  level: string
  platform: string | null
  url: string | null
  timestamp: string
  receivedAt: string
  breadcrumbCount: number
}

export interface EventDetail extends Omit<EventSummary, 'breadcrumbCount'> {
  breadcrumbs: Breadcrumb[]
  raw: unknown
}

export const useEventsStore = defineStore('events', () => {
  const events = ref<EventSummary[]>([])
  const current = ref<EventDetail | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function request<T>(url: string, init?: RequestInit): Promise<T | null> {
    loading.value = true
    error.value = null
    try {
      const res = await fetch(url, init)
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      return res.status === 204 ? null : ((await res.json()) as T)
    } catch (err) {
      error.value = (err as Error).message
      return null
    } finally {
      loading.value = false
    }
  }

  async function fetchEvents() {
    events.value = (await request<EventSummary[]>('/api/events')) ?? []
  }

  async function fetchEvent(id: string) {
    current.value = null
    current.value = await request<EventDetail>(`/api/events/${encodeURIComponent(id)}`)
  }

  async function clearEvents() {
    await request('/api/events', { method: 'DELETE' })
    events.value = []
  }

  return { events, current, loading, error, fetchEvents, fetchEvent, clearEvents }
})
