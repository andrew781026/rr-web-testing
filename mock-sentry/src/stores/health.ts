import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useHealthStore = defineStore('health', () => {
  const status = ref('checking...')

  async function check() {
    try {
      const res = await fetch('/api/health')
      status.value = JSON.stringify(await res.json())
    } catch (err) {
      status.value = `error: ${(err as Error).message}`
    }
  }

  return { status, check }
})
