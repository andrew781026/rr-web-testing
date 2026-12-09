<script setup lang="ts">
import { onMounted } from 'vue'
import { formatDate } from '../api'
import FilterBar from '../components/FilterBar.vue'
import { useIssuesStore } from '../stores/issues'

const store = useIssuesStore()
onMounted(() => store.fetchIssues())
</script>

<template>
  <main class="page">
    <header class="page__header"><h1>Issues</h1></header>
    <p class="muted">相同錯誤會合併成一個 issue：例外類型加上最上層的專案程式碼位置；訊息則忽略其中的數字。</p>

    <div class="toolbar">
      <FilterBar v-model="store.filters" :levels="store.levels" :projects="store.projects" />
    </div>

    <p v-if="store.error" class="error">{{ store.error }}</p>
    <p v-else-if="!store.issues.length" class="muted">尚無 issue。</p>
    <p v-else-if="!store.filtered.length" class="muted">沒有符合條件的 issue。</p>
    <table v-else class="data-table">
      <thead>
        <tr><th>Issue</th><th>等級</th><th>次數</th><th>首次發生</th><th>最後發生</th><th>Replays</th></tr>
      </thead>
      <tbody>
        <tr v-for="i in store.filtered" :key="i.id">
          <td><RouterLink :to="{ name: 'issue', params: { id: i.id } }">{{ i.title }}</RouterLink></td>
          <td><span :class="['level', `level--${i.level}`]">{{ i.level }}</span></td>
          <td><strong>{{ i.count }}</strong></td>
          <td>{{ formatDate(i.firstSeen) }}</td>
          <td>{{ formatDate(i.lastSeen) }}</td>
          <td>{{ i.replayCount }}</td>
        </tr>
      </tbody>
    </table>
  </main>
</template>
