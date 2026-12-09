import type { eventWithTime } from 'rrweb/typings/types'

export function useRecorder() {
  const events = ref<eventWithTime[]>([])
  const isRecording = ref(false)
  let stopFn: (() => void) | null = null

  async function startRecording() {
    const { record } = await import('rrweb')
    isRecording.value = true
    stopFn = record({
      emit(event) {
        events.value.push(event)
      },
    })
  }

  function stopRecording() {
    stopFn?.()
    stopFn = null
    isRecording.value = false
  }

  function clearEvents() {
    events.value = []
  }

  function exportToTxt() {
    const content = events.value.map((e: eventWithTime) => JSON.stringify(e)).join('\n')
    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `rrweb-events-${Date.now()}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  return { events, isRecording, startRecording, stopRecording, clearEvents, exportToTxt }
}