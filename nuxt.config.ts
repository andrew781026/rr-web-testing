// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: ['@element-plus/nuxt', '@sentry/nuxt/module'],

  sentry: {
    org: 'ezoom',
    project: 'ezoom'
  },

  sourcemap: {
    client: 'hidden'
  },

  runtimeConfig: {
    public: {
      openWeatherApiKey: process.env.OPENWEATHER_API_KEY ?? '',
    },
  },
})