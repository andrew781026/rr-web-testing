import { createRouter, createWebHistory } from 'vue-router'
import DashboardView from '../views/DashboardView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'dashboard', component: DashboardView },
    { path: '/events', name: 'events', component: () => import('../views/EventsView.vue') },
    // an event is shown inside its issue page
    { path: '/events/:id', name: 'event', component: () => import('../views/EventRedirect.vue'), props: true },
    { path: '/issues', name: 'issues', component: () => import('../views/IssuesView.vue') },
    { path: '/issues/:id', name: 'issue', component: () => import('../views/IssueView.vue'), props: true },
    { path: '/replays', name: 'replays', component: () => import('../views/ReplaysView.vue') },
    { path: '/replays/:id', name: 'replay', component: () => import('../views/ReplayView.vue'), props: true },
    { path: '/logs', name: 'logs', component: () => import('../views/LogsView.vue') },
    { path: '/vitals', name: 'vitals', component: () => import('../views/VitalsView.vue') },
  ],
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    // section jumps within the issue page; 72px keeps the sticky section tabs from covering the heading
    if (to.hash && to.path === from.path && document.querySelector(to.hash)) return { el: to.hash, top: 72, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }
    if (to.path !== from.path) return { top: 0 }
    return false
  },
})

export default router
