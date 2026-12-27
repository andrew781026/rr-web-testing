<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { formatClock } from '../api'
import Sparkline from '../components/Sparkline.vue'
import { useIssuesStore } from '../stores/issues'

const store = useIssuesStore()
onMounted(() => store.fetchIssues())

const eventTotal = computed(() => store.filtered.reduce((sum, i) => sum + i.count, 0))
</script>

<template>
  <main class="page">
    <header class="page__title">
      <h1>Issues</h1>
      <p class="page__intro">同類錯誤依「例外類型 + 最上層的專案程式碼位置」合併，訊息裡的數字換成 &lt;n&gt;。</p>
    </header>

    <form class="filter-panel" role="search" aria-label="篩選 Issues" @submit.prevent>
      <label class="field grow">搜尋
        <input v-model="store.filters.query" class="input input--search" type="search" placeholder="錯誤訊息、檔名或函式名稱" />
      </label>
      <label class="field fixed">專案
        <select v-model="store.filters.project" class="select">
          <option value="">全部專案</option>
          <option v-for="p in store.projects" :key="p" :value="p">專案 {{ p }}</option>
        </select>
      </label>
      <label class="field fixed">等級
        <select v-model="store.filters.level" class="select">
          <option value="">全部等級</option>
          <option v-for="l in store.levels" :key="l" :value="l">{{ l }}</option>
        </select>
      </label>
      <label class="field fixed">排序
        <select v-model="store.sort" class="select">
          <option value="lastSeen">最後發生</option>
          <option value="count">次數</option>
          <option value="firstSeen">首次發生</option>
        </select>
      </label>
    </form>

    <p v-if="store.error" class="error">{{ store.error }}</p>
    <p v-else-if="!store.issues.length" class="empty">尚無 issue。在 SDK 送出錯誤或訊息後就會出現在這裡。</p>
    <p v-else-if="!store.filtered.length" class="empty">沒有符合條件的 issue。</p>

    <section v-else class="panel" aria-label="Issue 清單">
      <div class="panel__head">
        <span>{{ store.filtered.length }} 個 Issue · {{ eventTotal }} 個事件</span>
        <span>有新事件時會即時更新</span>
      </div>
      <ul class="issue-list">
        <li v-for="i in store.filtered" :key="i.id" class="issue-row" data-testid="issue-row">
          <div class="issue-row__main">
            <div class="issue-row__title">
              <span :class="['level', `level--${i.level}`]">{{ i.level }}</span>
              <RouterLink :to="{ name: 'issue', params: { id: i.id } }">{{ i.groupTitle }}</RouterLink>
            </div>
            <span v-if="i.culprit" class="issue-row__culprit">{{ i.culprit }}</span>
            <div class="issue-row__meta">
              <span>專案 {{ i.projectId }}</span>
              <span>首次 {{ formatClock(i.firstSeen) }}</span>
              <span>最後 {{ formatClock(i.lastSeen) }}</span>
              <RouterLink v-if="i.replayIds.length" :to="{ name: 'issue', params: { id: i.id }, hash: '#replay' }">
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M7 5l12 7-12 7z" /></svg>
                有 Replay
              </RouterLink>
            </div>
          </div>
          <Sparkline :values="i.trend" :label="`近 12 分鐘事件趨勢，共 ${i.trend.reduce((a, b) => a + b, 0)} 筆`" />
          <div class="issue-row__counts">
            <div class="stat"><strong data-testid="issue-count">{{ i.count }}</strong><span>事件</span></div>
            <div class="stat"><strong>{{ i.userCount || '—' }}</strong><span>使用者</span></div>
          </div>
        </li>
      </ul>
    </section>
  </main>
</template>
