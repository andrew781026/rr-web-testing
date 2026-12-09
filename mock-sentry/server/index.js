import express from 'express'
import { parseEnvelope, toStoredEvent } from './envelope.js'

const app = express()
const PORT = Number(process.env.PORT) || 3001
const MAX_EVENTS = 200

/** In-memory event store, newest first. */
const events = []

function saveEvent(projectId, raw) {
  events.unshift(toStoredEvent(projectId, raw))
  events.length = Math.min(events.length, MAX_EVENTS)
}

// The Sentry browser SDK posts cross-origin from the app under test.
app.use('/api', (req, res, next) => {
  res.set({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': '*',
  })
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})

const rawBody = express.raw({ type: () => true, limit: '20mb' })

// Sentry SDK ingest endpoints (DSN: http://<key>@localhost:3001/<projectId>)
app.post('/api/:projectId/envelope', rawBody, (req, res) => {
  const { header, items } = parseEnvelope(req.body)
  for (const item of items) {
    if (item.header.type === 'event' && item.payload) saveEvent(req.params.projectId, item.payload)
  }
  res.json({ id: header.event_id ?? null })
})

app.post('/api/:projectId/store', rawBody, (req, res) => {
  const payload = JSON.parse(req.body.toString('utf8'))
  saveEvent(req.params.projectId, payload)
  res.json({ id: payload.event_id ?? null })
})

// Viewer API
app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.get('/api/events', (_req, res) => {
  res.json(events.map(({ breadcrumbs, raw, ...summary }) => ({ ...summary, breadcrumbCount: breadcrumbs.length })))
})

app.get('/api/events/:id', (req, res) => {
  const event = events.find((e) => e.id === req.params.id)
  if (!event) return res.status(404).json({ error: 'Event not found' })
  res.json(event)
})

app.delete('/api/events', (_req, res) => {
  events.length = 0
  res.sendStatus(204)
})

app.listen(PORT, () => {
  console.log(`mock-sentry server listening on http://localhost:${PORT}`)
})
