import express from 'express'
import { parseEnvelope } from './envelope.js'
import { summarizeEvent, toStoredEvent } from './events.js'
import { applyReplayEvent, createReplay, decodeRecording, replayEvents, summarizeReplay } from './replays.js'
import { pageHintFromSpan, samplesFromSpan, samplesFromTransaction, summarizeVitals, VITALS } from './vitals.js'

const app = express()
const PORT = Number(process.env.PORT) || 3001
const MAX_EVENTS = 200
const MAX_REPLAYS = 50
const MAX_VITAL_SAMPLES = 1000

// ---- In-memory store (cleared on restart) ----

/** Error / message events, newest first. */
const events = []
/** Replays by id, in insertion order. */
const replays = new Map()
/** Individual Web Vitals measurements, newest first. */
const vitalSamples = []
/** pageload span id → page path, for vitals reported on standalone spans. */
const segmentPages = new Map()

// ---- Live updates (Server-Sent Events) ----

const clients = new Set()

function notify(kind) {
  const message = `data: ${JSON.stringify({ kind, at: new Date().toISOString() })}\n\n`
  for (const res of clients) res.write(message)
}

// ---- Ingest ----

function saveEvent(projectId, raw) {
  events.unshift(toStoredEvent(projectId, raw))
  events.length = Math.min(events.length, MAX_EVENTS)
}

function getOrCreateReplay(projectId, replayEvent) {
  let replay = replays.get(replayEvent.replay_id)
  if (!replay) {
    replay = createReplay(projectId, replayEvent)
    replays.set(replay.id, replay)
    if (replays.size > MAX_REPLAYS) replays.delete(replays.keys().next().value)
  }
  return replay
}

function saveVitals(samples) {
  vitalSamples.unshift(...samples)
  vitalSamples.length = Math.min(vitalSamples.length, MAX_VITAL_SAMPLES)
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
  const { projectId } = req.params
  const { header, items } = parseEnvelope(req.body)
  const changed = new Set()

  const replayEvent = items.find((i) => i.header.type === 'replay_event')?.payload
  for (const item of items) {
    try {
      switch (item.header.type) {
        case 'event':
          if (item.payload) {
            saveEvent(projectId, item.payload)
            changed.add('events')
          }
          break
        case 'transaction':
          if (item.payload) {
            saveVitals(samplesFromTransaction(projectId, item.payload))
            changed.add('vitals')
          }
          break
        case 'span': {
          // v2 container `{ version: 2, items: [...] }` (span streaming) or a single v1 span
          const spans = item.payload?.items ?? (item.payload ? [item.payload] : [])
          for (const span of spans) {
            const hint = pageHintFromSpan(span)
            if (hint) segmentPages.set(...hint)
          }
          if (segmentPages.size > 500) segmentPages.delete(segmentPages.keys().next().value)
          const samples = spans.flatMap((span) => samplesFromSpan(projectId, span))
          if (samples.length) {
            saveVitals(samples)
            changed.add('vitals')
          }
          break
        }
        case 'replay_event':
          if (item.payload) {
            applyReplayEvent(getOrCreateReplay(projectId, item.payload), item.payload)
            changed.add('replays')
          }
          break
        case 'replay_recording':
          if (replayEvent) {
            const { segmentId, events: rrwebEvents } = decodeRecording(item.body)
            getOrCreateReplay(projectId, replayEvent).segments.set(segmentId, rrwebEvents)
            changed.add('replays')
          }
          break
      }
    } catch (err) {
      console.warn(`[mock-sentry] could not process ${item.header.type} item:`, err.message)
    }
  }

  for (const kind of changed) notify(kind)
  res.json({ id: header.event_id ?? null })
})

app.post('/api/:projectId/store', rawBody, (req, res) => {
  const payload = JSON.parse(req.body.toString('utf8'))
  saveEvent(req.params.projectId, payload)
  notify('events')
  res.json({ id: payload.event_id ?? null })
})

// ---- Viewer API ----

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.get('/api/stream', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  res.flushHeaders()
  res.write(': connected\n\n')
  clients.add(res)
  // keep proxies from closing an idle stream
  const ping = setInterval(() => res.write(': ping\n\n'), 25_000)
  req.on('close', () => {
    clearInterval(ping)
    clients.delete(res)
  })
})

app.get('/api/events', (_req, res) => {
  res.json(events.map(summarizeEvent))
})

app.get('/api/events/:id', (req, res) => {
  const event = events.find((e) => e.id === req.params.id)
  if (!event) return res.status(404).json({ error: 'Event not found' })
  const replay = event.replayId ? replays.get(event.replayId) : null
  res.json({ ...event, replayAvailable: !!replay?.segments.size })
})

function buildIssues() {
  const issues = new Map()
  // events are newest first, so the first one seen per issue is the latest
  for (const e of events) {
    let issue = issues.get(e.issueId)
    if (!issue) {
      issue = {
        id: e.issueId,
        projectId: e.projectId,
        title: e.title,
        level: e.level,
        count: 0,
        firstSeen: e.timestamp,
        lastSeen: e.timestamp,
        latestEventId: e.id,
        replayCount: 0,
      }
      issues.set(e.issueId, issue)
    }
    issue.count++
    if (e.timestamp < issue.firstSeen) issue.firstSeen = e.timestamp
    if (e.replayId) issue.replayCount++
  }
  return [...issues.values()].sort((a, b) => b.lastSeen.localeCompare(a.lastSeen))
}

app.get('/api/issues', (_req, res) => {
  res.json(buildIssues())
})

app.get('/api/issues/:id', (req, res) => {
  const issue = buildIssues().find((i) => i.id === req.params.id)
  if (!issue) return res.status(404).json({ error: 'Issue not found' })
  res.json({ ...issue, events: events.filter((e) => e.issueId === issue.id).map(summarizeEvent) })
})

app.get('/api/replays', (_req, res) => {
  res.json([...replays.values()].map(summarizeReplay).reverse())
})

app.get('/api/replays/:id', (req, res) => {
  const replay = replays.get(req.params.id)
  if (!replay) return res.status(404).json({ error: 'Replay not found' })
  res.json({ ...summarizeReplay(replay), events: replayEvents(replay) })
})

app.get('/api/vitals', (_req, res) => {
  const pageOf = (segmentId) => segmentPages.get(segmentId) ?? null
  res.json({
    definitions: VITALS,
    pages: summarizeVitals(vitalSamples, pageOf),
    samples: vitalSamples.slice(0, 100).map((s) => ({ ...s, page: s.page ?? pageOf(s.segmentId) ?? '(unknown)' })),
  })
})

app.get('/api/stats', (_req, res) => {
  const byLevel = {}
  for (const e of events) byLevel[e.level] = (byLevel[e.level] ?? 0) + 1

  // events per minute over the last 30 minutes, oldest first
  const MINUTES = 30
  const now = Date.now()
  const start = Math.floor(now / 60_000) * 60_000 - (MINUTES - 1) * 60_000
  const timeline = Array.from({ length: MINUTES }, (_, i) => ({
    minute: new Date(start + i * 60_000).toISOString(),
    count: 0,
  }))
  for (const e of events) {
    const index = Math.floor((Date.parse(e.timestamp) - start) / 60_000)
    if (index >= 0 && index < MINUTES) timeline[index].count++
  }

  res.json({
    eventCount: events.length,
    issueCount: buildIssues().length,
    replayCount: replays.size,
    vitalSampleCount: vitalSamples.length,
    byLevel,
    timeline,
    topIssues: buildIssues()
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
  })
})

/** Clears everything: events, replays and Web Vitals. */
app.delete('/api/events', (_req, res) => {
  events.length = 0
  replays.clear()
  vitalSamples.length = 0
  segmentPages.clear()
  notify('cleared')
  res.sendStatus(204)
})

app.listen(PORT, () => {
  console.log(`mock-sentry server listening on http://localhost:${PORT}`)
})
