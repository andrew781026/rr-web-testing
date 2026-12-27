<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import type { EventSummary } from '../stores/events'

/** An event is read inside its issue: /events/:id opens /issues/<issue>?event=:id. */
const props = defineProps<{ id: string }>()
const router = useRouter()
const error = ref<string | null>(null)

watch(
  () => props.id,
  async (id) => {
    try {
      const event = await api<EventSummary>(`/api/events/${encodeURIComponent(id)}`)
      if (event) router.replace({ name: 'issue', params: { id: event.issueId }, query: { event: id } })
    } catch (err) {
      error.value = (err as Error).message.startsWith('404') ? '找不到這筆事件，可能已被清除。' : (err as Error).message
    }
  },
  { immediate: true },
)
</script>

<template>
  <main class="page">
    <p v-if="error" class="error">{{ error }}</p>
    <p v-else class="muted">開啟事件所屬的 Issue…</p>
    <RouterLink v-if="error" to="/issues">回到 Issues</RouterLink>
  </main>
</template>
