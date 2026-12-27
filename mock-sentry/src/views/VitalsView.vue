<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { formatDate } from '../api'
import RatingBadge from '../components/RatingBadge.vue'
import { useInsightsStore, type VitalName } from '../stores/insights'

const insights = useInsightsStore()
onMounted(() => insights.fetchVitals())

const ORDER: VitalName[] = ['lcp', 'inp', 'cls', 'fcp', 'ttfb']
const data = computed(() => insights.vitals)

function format(name: VitalName, value: number) {
  const unit = data.value?.definitions[name].unit
  return unit === 'ms' ? `${Math.round(value)} ms` : value.toFixed(3)
}
</script>

<template>
  <main class="page">
    <header class="page__title">
      <h1>Web Vitals</h1>
      <p class="page__intro">由 <code>browserTracingIntegration</code> 收集。每頁顯示第 75 百分位數（p75），與 Google 評估 Core Web Vitals 的方式相同。</p>
    </header>

    <p v-if="insights.error" class="error">{{ insights.error }}</p>
    <p v-else-if="!data" class="muted">載入中…</p>
    <p v-else-if="!data.pages.length" class="empty">尚未收到任何 Web Vitals。</p>

    <template v-else>
      <div class="panel table-wrap">
      <table class="data-table vitals-table">
        <thead>
          <tr>
            <th>頁面</th>
            <th v-for="n in ORDER" :key="n">{{ data.definitions[n].label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in data.pages" :key="p.page">
            <td><code>{{ p.page }}</code></td>
            <td v-for="n in ORDER" :key="n" :data-vital="n">
              <template v-if="p.vitals[n]">
                <div class="vital-value">{{ format(n, p.vitals[n]!.p75) }}</div>
                <RatingBadge :rating="p.vitals[n]!.rating" />
                <div class="muted vital-count">{{ p.vitals[n]!.count }} 筆</div>
              </template>
              <span v-else class="muted">—</span>
            </td>
          </tr>
        </tbody>
      </table>
      </div>

      <details class="card">
        <summary>門檻說明</summary>
        <table class="data-table">
          <thead><tr><th>指標</th><th>良好</th><th>不佳</th></tr></thead>
          <tbody>
            <tr v-for="n in ORDER" :key="n">
              <td>{{ data.definitions[n].label }}</td>
              <td>≤ {{ format(n, data.definitions[n].thresholds[0]) }}</td>
              <td>&gt; {{ format(n, data.definitions[n].thresholds[1]) }}</td>
            </tr>
          </tbody>
        </table>
      </details>

      <section class="card">
      <h2>最近的量測</h2>
      <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>時間</th><th>指標</th><th>數值</th><th>頁面</th></tr></thead>
        <tbody>
          <tr v-for="(s, i) in data.samples.slice(0, 20)" :key="i">
            <td>{{ formatDate(s.timestamp) }}</td>
            <td>{{ data.definitions[s.name].label }}</td>
            <td>{{ format(s.name, s.value) }}</td>
            <td><code>{{ s.page }}</code></td>
          </tr>
        </tbody>
      </table>
      </div>
      </section>
    </template>
  </main>
</template>
