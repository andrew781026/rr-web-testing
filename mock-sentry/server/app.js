import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { isPlainObject, parseEnvelope } from './envelope.js'
import { culpritOf, normalizeText, summarizeEvent, toStoredEvent, userKeyOf } from './events.js'
import { toStoredLogs } from './logs.js'
import { symbolicateExceptions } from './sourcemaps.js'
import { applyReplayEvent, createReplay, decodeRecording, replayEvents, summarizeReplay } from './replays.js'
import { pageHintFromSpan, samplesFromSpan, samplesFromTransaction, summarizeVitals, VITALS } from './vitals.js'

/**
 * The mock-sentry Express app: Sentry ingest endpoints, the viewer API and (when built) the viewer.
 * Each call has its own in-memory store, so tests can start a fresh one.
 *
 * @param {object} options
 * @param {ReturnType<import('./storage.js').createStorage>} [options.storage] on-disk snapshot; memory only when omitted
 * @param {string | null} [options.distDir] built viewer to serve (default: ../dist when it exists); null serves no viewer
 */
export function createApp({ storage = memoryOnly(), distDir = fileURLToPath(new URL('../dist', import.meta.url)) } = {}) {
  const app = express()
  const MAX_EVENTS = 200
  const MAX_REPLAYS = 50
  const MAX_VITAL_SAMPLES = 1000
  const MAX_LOGS = 1000

  // ---- In-memory store, persisted to disk (see storage.js) ----

  /** Error / message events, newest first. */
  const events = []
  /** Replays by id, in insertion order. */
  const replays = new Map()
  /** Individual Web Vitals measurements, newest first. */
  const vitalSamples = []
  /** pageload span id → page path, for vitals reported on standalone spans. */
  const segmentPages = new Map()
  /** Logs sent with `Sentry.logger.*`, newest first. */
  const logs = []


  /** Everything in the store as plain JSON (replay segments are a Map). */
  function snapshot() {
    return {
      version: 1,
      savedAt: new Date().toISOString(),
      events,
      logs,
      replays: [...replays.values()].map((r) => ({ ...r, segments: [...r.segments] })),
      vitalSamples,
      segmentPages: [...segmentPages],
    }
  }

  function restore(data) {
    events.push(...(data.events ?? []))
    logs.push(...(data.logs ?? []))
    for (const r of data.replays ?? []) replays.set(r.id, { ...r, segments: new Map(r.segments) })
    vitalSamples.push(...(data.vitalSamples ?? []))
    for (const [k, v] of data.segmentPages ?? []) segmentPages.set(k, v)
  }

  const saved = storage.load()
  if (saved) restore(saved)


  // ---- Live updates (Server-Sent Events) ----

  const clients = new Set()

  function notify(kind) {
    if (kind !== 'cleared') storage.save(snapshot)
    const message = `data: ${JSON.stringify({ kind, at: new Date().toISOString() })}\n\n`
    for (const res of clients) res.write(message)
  }

  // ---- Ingest ----

  /** Stack frames are mapped to the original source first (falls back to the raw frames). */
  async function saveEvent(projectId, raw) {
    const exceptionValues = await symbolicateExceptions(raw).catch((err) => {
      console.warn('[mock-sentry] could not apply source maps:', err.message)
      return null
    })
    events.unshift(toStoredEvent(projectId, raw, exceptionValues ?? raw.exception?.values))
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

  function saveLogs(newLogs) {
    logs.unshift(...newLogs)
    logs.length = Math.min(logs.length, MAX_LOGS)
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
  app.post('/api/:projectId/envelope', rawBody, async (req, res) => {
    const { projectId } = req.params
    let envelope
    try {
      envelope = parseEnvelope(req.body)
    } catch (err) {
      return res.status(400).json({ error: `Invalid envelope: ${err.message}` })
    }
    const { header, items } = envelope
    const changed = new Set()

    const replayEvent = items.find((i) => i.header.type === 'replay_event')?.payload
    for (const item of items) {
      try {
        switch (item.header.type) {
          case 'event':
            if (item.payload) {
              await saveEvent(projectId, item.payload)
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
          case 'log': {
            const stored = toStoredLogs(projectId, item.payload)
            if (stored.length) {
              saveLogs(stored)
              changed.add('logs')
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

  app.post('/api/:projectId/store', rawBody, async (req, res) => {
    let payload
    try {
      payload = JSON.parse(req.body.toString('utf8'))
    } catch (err) {
      return res.status(400).json({ error: `Invalid event: ${err.message}` })
    }
    if (!isPlainObject(payload)) return res.status(400).json({ error: 'Invalid event: not a JSON object' })
    await saveEvent(req.params.projectId, payload)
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

  /** Minutes covered by each issue's trend (one bar per minute, oldest first). */
  const TREND_MINUTES = 12

  function buildIssues(list = events) {
    const issues = new Map()
    const users = new Map()
    const trendStart = Math.floor(Date.now() / 60_000) * 60_000 - (TREND_MINUTES - 1) * 60_000
    // events are newest first, so the first one seen per issue is the latest
    for (const e of list) {
      let issue = issues.get(e.issueId)
      if (!issue) {
        issue = {
          id: e.issueId,
          projectId: e.projectId,
          title: e.title,
          groupTitle: normalizeText(e.title),
          culprit: culpritOf(e),
          level: e.level,
          count: 0,
          userCount: 0,
          firstSeen: e.timestamp,
          lastSeen: e.timestamp,
          latestEventId: e.id,
          replayCount: 0,
          replayIds: [],
          trend: Array(TREND_MINUTES).fill(0),
        }
        issues.set(e.issueId, issue)
        users.set(e.issueId, new Set())
      }
      issue.count++
      if (e.timestamp < issue.firstSeen) issue.firstSeen = e.timestamp
      if (e.replayId) {
        issue.replayCount++
        if (!issue.replayIds.includes(e.replayId)) issue.replayIds.push(e.replayId)
      }
      const user = userKeyOf(e)
      if (user) users.get(e.issueId).add(user)
      const minute = Math.floor((Date.parse(e.timestamp) - trendStart) / 60_000)
      if (minute >= 0 && minute < TREND_MINUTES) issue.trend[minute]++
    }
    for (const issue of issues.values()) issue.userCount = users.get(issue.id).size
    return [...issues.values()].sort((a, b) => b.lastSeen.localeCompare(a.lastSeen))
  }

  app.get('/api/issues', (_req, res) => {
    res.json(buildIssues())
  })

  app.get('/api/issues/:id', (req, res) => {
    const issue = buildIssues().find((i) => i.id === req.params.id)
    if (!issue) return res.status(404).json({ error: 'Issue not found' })
    res.json({
      ...issue,
      events: events.filter((e) => e.issueId === issue.id).map(summarizeEvent),
      // the replays recorded around this issue's events, newest first
      replays: issue.replayIds.map((id) => replays.get(id)).filter(Boolean).map(summarizeReplay),
    })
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

  app.get('/api/logs', (_req, res) => {
    res.json(logs)
  })

  // ---- Export: download as JSON files ----

  function sendDownload(res, name, data) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    res.set('Content-Disposition', `attachment; filename="mock-sentry-${name}-${stamp}.json"`)
    res.type('application/json').send(JSON.stringify(data, null, 2))
  }

  /** Full events, including the raw payload the SDK sent. */
  app.get('/api/export/events', (_req, res) => sendDownload(res, 'events', events))
  app.get('/api/export/logs', (_req, res) => sendDownload(res, 'logs', logs))
  /** Everything in the store (the same shape as the on-disk snapshot). */
  app.get('/api/export', (_req, res) => sendDownload(res, 'all', snapshot()))

  app.get('/api/stats', (req, res) => {
    // ?project=<id> narrows every figure to one project
    const project = req.query.project ? String(req.query.project) : null
    const inProject = (x) => !project || x.projectId === project
    const scopedEvents = events.filter(inProject)
    const scopedReplays = [...replays.values()].filter(inProject).map(summarizeReplay)
    const issues = buildIssues(scopedEvents)

    const byLevel = {}
    for (const e of scopedEvents) byLevel[e.level] = (byLevel[e.level] ?? 0) + 1

    // events per minute over the last 30 minutes, oldest first
    const MINUTES = 30
    const now = Date.now()
    const start = Math.floor(now / 60_000) * 60_000 - (MINUTES - 1) * 60_000
    const timeline = Array.from({ length: MINUTES }, (_, i) => ({
      minute: new Date(start + i * 60_000).toISOString(),
      count: 0,
    }))
    for (const e of scopedEvents) {
      const index = Math.floor((Date.parse(e.timestamp) - start) / 60_000)
      if (index >= 0 && index < MINUTES) timeline[index].count++
    }

    res.json({
      eventCount: scopedEvents.length,
      issueCount: issues.length,
      replayCount: scopedReplays.length,
      vitalSampleCount: vitalSamples.filter(inProject).length,
      logCount: logs.filter(inProject).length,
      byLevel,
      timeline,
      // the small print under each dashboard figure
      recentEventCount: timeline.reduce((sum, m) => sum + m.count, 0),
      errorIssueCount: issues.filter((i) => i.level === 'error' || i.level === 'fatal').length,
      latestErrorAt: scopedEvents.find((e) => e.level === 'error' || e.level === 'fatal')?.timestamp ?? null,
      longestReplayMs: Math.max(0, ...scopedReplays.map((r) => r.durationMs)),
      projects: [...new Set([...events, ...logs].map((x) => x.projectId))].sort(),
      topIssues: issues.sort((a, b) => b.count - a.count).slice(0, 5),
    })
  })

  /** Clears everything: events, logs, replays and Web Vitals, on disk too. */
  app.delete('/api/events', (_req, res) => {
    events.length = 0
    logs.length = 0
    replays.clear()
    vitalSamples.length = 0
    segmentPages.clear()
    storage.clear()
    notify('cleared')
    res.sendStatus(204)
  })

  // ---- Production: serve the built viewer (npm run build → dist/) with an SPA fallback ----

  if (distDir && existsSync(join(distDir, 'index.html'))) {
    app.use(express.static(distDir))
    // client-side routes (/events/:id, /logs, …) all load index.html
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) return next()
      // relative to `root`: send() refuses absolute paths with a dot-directory (e.g. .claude/worktrees)
      res.sendFile('index.html', { root: distDir })
    })
  }

  return {
    app,
    storage,
    /** What was restored from disk at startup (null when nothing was). */
    restored: saved ? { events: events.length, logs: logs.length, replays: replays.size } : null,
    /** Ends open SSE streams (so a server can close). */
    closeStreams() {
      for (const res of clients) res.end()
      clients.clear()
    },
  }
}

/** A storage that never touches the disk. */
function memoryOnly() {
  return { enabled: false, file: null, load: () => null, save() {}, flush() {}, clear() {} }
}
