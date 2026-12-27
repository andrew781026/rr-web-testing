<script setup lang="ts">
import type { EventFilters } from '../stores/events'

withDefaults(defineProps<{ levels: string[]; projects: string[]; placeholder?: string }>(), {
  placeholder: '搜尋標題或 ID…',
})
const filters = defineModel<EventFilters>({ required: true })
</script>

<template>
  <div class="filters" role="search">
    <input v-model="filters.query" class="input input--search" type="search" :placeholder="placeholder" aria-label="搜尋" />
    <select v-model="filters.level" class="select" aria-label="等級">
      <option value="">全部等級</option>
      <option v-for="l in levels" :key="l" :value="l">{{ l }}</option>
    </select>
    <select v-model="filters.project" class="select" aria-label="專案">
      <option value="">全部專案</option>
      <option v-for="p in projects" :key="p" :value="p">專案 {{ p }}</option>
    </select>
  </div>
</template>
