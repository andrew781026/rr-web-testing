const BASE_URL = 'https://api.openweathermap.org/data/3.0'

export function useWeather(initialCoords?: { lat: number; lon: number }) {
  const config = useRuntimeConfig()
  const apiKey = config.public.openWeatherApiKey

  const weather = ref<OneCallData | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function fetchWeatherByCoords(lat: number, lon: number) {
    loading.value = true
    error.value = null
    try {
      const data = await $fetch<OneCallData>(`${BASE_URL}/onecall`, {
        params: { lat, lon, appid: apiKey, units: 'metric', exclude: 'minutely,alerts' },
      })
      weather.value = data
    } catch (e: any) {
      error.value = e?.data?.message ?? 'Failed to fetch weather'
    } finally {
      loading.value = false
    }
  }

  function fetchByGeolocation() {
    if (!navigator.geolocation) {
      error.value = 'Geolocation not supported'
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => void fetchWeatherByCoords(pos.coords.latitude, pos.coords.longitude),
      () => { error.value = 'Unable to get location' },
    )
  }

  onMounted(() => {
    if (initialCoords) {
      fetchWeatherByCoords(initialCoords.lat, initialCoords.lon)
    } else {
      fetchByGeolocation()
    }
  })

  return { weather, loading, error, fetchWeatherByCoords, fetchByGeolocation }
}

export interface CurrentWeather {
  dt: number
  temp: number
  feels_like: number
  humidity: number
  pressure: number
  wind_speed: number
  wind_deg: number
  visibility: number
  sunrise: number
  sunset: number
  weather: { id: number; main: string; description: string; icon: string }[]
}

export interface HourlyWeather {
  dt: number
  temp: number
  feels_like: number
  humidity: number
  wind_speed: number
  weather: { id: number; main: string; description: string; icon: string }[]
}

export interface DailyWeather {
  dt: number
  temp: { day: number; min: number; max: number; night: number }
  humidity: number
  wind_speed: number
  weather: { id: number; main: string; description: string; icon: string }[]
}

export interface OneCallData {
  lat: number
  lon: number
  timezone: string
  current: CurrentWeather
  hourly: HourlyWeather[]
  daily: DailyWeather[]
}
