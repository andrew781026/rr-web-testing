import { createRouter, createWebHistory } from 'vue-router'
import DashboardView from '../views/DashboardView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'dashboard', component: DashboardView },
    { path: '/events', name: 'events', component: () => import('../views/EventsView.vue') },
    { path: '/events/:id', name: 'event', component: () => import('../views/EventView.vue'), props: true },
    { path: '/issues', name: 'issues', component: () => import('../views/IssuesView.vue') },
    { path: '/issues/:id', name: 'issue', component: () => import('../views/IssueView.vue'), props: true },
    { path: '/replays', name: 'replays', component: () => import('../views/ReplaysView.vue') },
    { path: '/replays/:id', name: 'replay', component: () => import('../views/ReplayView.vue'), props: true },
    { path: '/logs', name: 'logs', component: () => import('../views/LogsView.vue') },
    { path: '/vitals', name: 'vitals', component: () => import('../views/VitalsView.vue') },
  ],
})

export default router
