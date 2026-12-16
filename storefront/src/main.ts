import { createPinia } from 'pinia'
import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import router from './router'
import { initSentry } from './sentry'

const app = createApp(App)
initSentry(app, router)
app.use(createPinia())
app.use(router)
app.mount('#app')
