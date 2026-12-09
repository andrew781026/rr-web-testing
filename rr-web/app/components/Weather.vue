<script setup lang="ts">
const { weather, loading, error, fetchByGeolocation } = useWeather()
</script>

<template>
  <div class="weather">
    <el-skeleton v-if="loading" :rows="4" animated />

    <el-alert v-else-if="error" :title="error" type="error" show-icon>
      <el-button size="small" @click="fetchByGeolocation">Retry</el-button>
    </el-alert>

    <el-card v-else-if="weather" class="weather__card">
      <template #header>
        <span>{{ weather.timezone }}</span>
        <el-button size="small" @click="fetchByGeolocation">Refresh</el-button>
      </template>

      <div class="weather__body">
        <img
          :src="`https://openweathermap.org/img/wn/${weather.current.weather[0].icon}@2x.png`"
          :alt="weather.current.weather[0].description"
        />
        <div class="weather__temp">{{ Math.round(weather.current.temp) }}°C</div>
        <div class="weather__desc">{{ weather.current.weather[0].description }}</div>
      </div>

      <el-descriptions :column="2" border>
        <el-descriptions-item label="Feels like">{{ Math.round(weather.current.feels_like) }}°C</el-descriptions-item>
        <el-descriptions-item label="Humidity">{{ weather.current.humidity }}%</el-descriptions-item>
        <el-descriptions-item label="Wind">{{ weather.current.wind_speed }} m/s</el-descriptions-item>
        <el-descriptions-item label="Pressure">{{ weather.current.pressure }} hPa</el-descriptions-item>
      </el-descriptions>

      <div class="weather__hourly">
        <div v-for="h in weather.hourly.slice(0, 6)" :key="h.dt" class="weather__hourly-item">
          <div>{{ new Date(h.dt * 1000).getHours() }}:00</div>
          <img :src="`https://openweathermap.org/img/wn/${h.weather[0].icon}.png`" :alt="h.weather[0].description" />
          <div>{{ Math.round(h.temp) }}°C</div>
        </div>
      </div>
    </el-card>
  </div>
</template>

<style scoped>
.weather {
  max-width: 480px;
  margin: 2rem auto;
}
.weather__card :deep(.el-card__header) {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.weather__body {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 1rem;
}
.weather__temp {
  font-size: 2.5rem;
  font-weight: bold;
}
.weather__desc {
  text-transform: capitalize;
  color: #666;
  margin-bottom: 1rem;
}
.weather__hourly {
  display: flex;
  justify-content: space-between;
  margin-top: 1rem;
  text-align: center;
}
.weather__hourly-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: 0.85rem;
}
</style>
