<script setup lang="ts">
import { onMounted } from 'vue'
import HelloWorld from '../components/HelloWorld.vue'
import { useHealthStore } from '../stores/health'

const health = useHealthStore()

onMounted(() => health.check())
</script>

<template>
  <p>API health: {{ health.status }}</p>
  <HelloWorld />
</template>
