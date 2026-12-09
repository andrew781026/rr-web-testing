<script setup lang="ts">
import { onMounted, ref } from 'vue'
import HelloWorld from './components/HelloWorld.vue'

const health = ref('checking...')

onMounted(async () => {
  try {
    const res = await fetch('/api/health')
    health.value = JSON.stringify(await res.json())
  } catch (err) {
    health.value = `error: ${(err as Error).message}`
  }
})
</script>

<template>
  <p>API health: {{ health }}</p>
  <HelloWorld />
</template>
