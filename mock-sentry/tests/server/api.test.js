import { deflateSync } from 'node:zlib'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { createApp } from '../../server/app.js'
import { sourceMapOptions } from '../../server/sourcemaps.js'
import { envelope, errorEvent, frame, GENERATED, inlineComment, sampleMap, serve, text } from '../helpers.js'

/** One fresh mock-sentry (memory only, no viewer) per file, on a free port. */
let api
let server
let close
let assets
beforeAll(async () => {
  const created = createApp({ distDir: null })
  close = created.closeStreams
  server = await new Promise((resolve) => {
    const s = created.app.listen(0, '127.0.0.1', () => resolve(s))
  })
  api = `http://127.0.0.1:${server.address().port}/api`
  // the "app under test": a transformed App.vue with an inline source map, like Vite's dev server
  assets = await serve({ '/src/App.vue': text(GENERATED + inlineComment(sampleMap('App.vue'))) })
})
afterAll(async () => {
  close()
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  await assets.close()
})
beforeEach(async () => {
  expect((await fetch(`${api}/events`, { method: 'DELETE' })).status).toBe(204)
})

const get = async (path) => {
  const res = await fetch(`${api}${path}`)
  return { status: res.status, headers: res.headers, body: res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text() }
}
const postEnvelope = (projectId, header, items) =>
  fetch(`${api}/${projectId}/envelope`, { method: 'POST', body: envelope(header, items) })

const appUrl = () => `${assets.base}/src/App.vue`
const sendError = (projectId = '1', extra = {}) => {
  const event = errorEvent([frame(appUrl())], { event_id: crypto.randomUUID().replaceAll('-', ''), request: { url: `${assets.base}/` }, ...extra })
  return postEnvelope(projectId, { event_id: event.event_id }, [[{ type: 'event' }, event]]).then(() => event)
}
const sendLogs = (projectId = '1', replayId = 'r1') =>
  postEnvelope(projectId, {}, [
    [
      { type: 'log' },
      {
        version: 2,
        items: [
          { timestamp: Date.now() / 1000, level: 'info', body: '選取 兵', attributes: { category: { value: 'game.select', type: 'string' }, 'sentry.replay_id': { value: replayId, type: 'string' } } },
          { timestamp: Date.now() / 1000, level: 'warn', body: '無法移動', attributes: {} },
        ],
      },
    ],
  ])
const sendReplay = (projectId = '1', replayId = 'r1', errorId = null) => {
  const now = Date.now()
  const rrweb = [
    { type: 4, timestamp: now, data: { href: 'http://localhost:5174/', width: 800, height: 600 } },
    { type: 3, timestamp: now + 2000, data: {} },
  ]
  const recording = Buffer.concat([Buffer.from('{"segment_id":0}\n'), deflateSync(JSON.stringify(rrweb))])
  return postEnvelope(projectId, {}, [
    [{ type: 'replay_event' }, { replay_id: replayId, replay_start_timestamp: now / 1000, timestamp: now / 1000, urls: ['http://localhost:5174/'], error_ids: errorId ? [errorId] : [] }],
    [{ type: 'replay_recording' }, recording],
  ])
}
const sendVitals = (projectId = '1') =>
  postEnvelope(projectId, {}, [
    [
      { type: 'span' },
      {
        version: 2,
        items: [
          { span_id: 'p1', end_timestamp: Date.now() / 1000, attributes: { 'sentry.segment.id': { value: 'p1' }, 'url.full': { value: 'http://localhost:5174/' }, 'browser.web_vital.fcp.value': { value: 900 }, 'browser.web_vital.ttfb.value': { value: 2000 } } },
          { span_id: 'l1', end_timestamp: Date.now() / 1000, attributes: { 'sentry.pageload.span_id': { value: 'p1' }, 'browser.web_vital.lcp.value': { value: 3000 } } },
        ],
      },
    ],
    [{ type: 'transaction' }, { transaction: '/cart', timestamp: Date.now() / 1000, measurements: { lcp: { value: 1000 } } }],
  ])

describe('接收端', () => {
  test('POST /api/:projectId/envelope 收下事件，stack frame 依 source map 換回 App.vue:87', async () => {
    const res = await postEnvelope('1', { event_id: 'a'.repeat(32) }, [[{ type: 'event' }, errorEvent([frame(appUrl())], { event_id: 'a'.repeat(32), request: { url: `${assets.base}/` } })]])
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 'a'.repeat(32) })
    const { body } = await get(`/events/${'a'.repeat(32)}`)
    expect(body.exceptions[0].frames[0]).toMatchObject({ filename: appUrl(), lineno: 87, colno: 3, function: 'throwTestError', generated: { lineno: 3, colno: 5 } })
    // the raw payload stays as the SDK sent it
    expect(body.raw.exception.values[0].stacktrace.frames[0].lineno).toBe(3)
  })

  test('envelope 裡壞掉的 item 不影響其他 item', async () => {
    const res = await postEnvelope('1', {}, [
      [{ type: 'replay_recording' }, 'not a recording'],
      [{ type: 'event' }, { message: '還是收得到', level: 'info' }],
    ])
    expect(res.status).toBe(200)
    expect((await get('/events')).body.map((e) => e.title)).toEqual(['還是收得到'])
  })

  test('POST /api/:projectId/store（舊版）', async () => {
    const res = await fetch(`${api}/3/store`, { method: 'POST', body: JSON.stringify({ event_id: 'b'.repeat(32), message: '舊版 store', level: 'warning' }) })
    expect(await res.json()).toEqual({ id: 'b'.repeat(32) })
    expect((await get('/events')).body[0]).toMatchObject({ title: '舊版 store', projectId: '3', level: 'warning' })
  })

  test('不合法的 envelope 與 store 內容回 400，伺服器照常運作', async () => {
    const bad = await fetch(`${api}/1/envelope`, { method: 'POST', body: 'not json\n{"type":"event"}\n{}' })
    expect(bad.status).toBe(400)
    expect((await bad.json()).error).toMatch(/^Invalid envelope/)
    const badItemHeader = await fetch(`${api}/1/envelope`, { method: 'POST', body: '{}\nnot json\n{}' })
    expect(badItemHeader.status).toBe(400)
    const badStore = await fetch(`${api}/1/store`, { method: 'POST', body: '{oops' })
    expect(badStore.status).toBe(400)
    expect((await get('/events')).body).toEqual([])
    expect((await get('/health')).body).toEqual({ ok: true })
  })

  test('store 收到不是物件的 JSON（null、數字、字串、陣列）回 400，不會存入', async () => {
    for (const body of ['null', '123', '"x"', '[]']) {
      const res = await fetch(`${api}/1/store`, { method: 'POST', body })
      expect(res.status, body).toBe(400)
      expect(await res.json()).toEqual({ error: 'Invalid event: not a JSON object' })
    }
    expect((await get('/events')).body).toEqual([])
  })

  test('envelope 的 event 等 item 不是物件時略過，其他 item 照常收下', async () => {
    for (const body of ['null', '123', '"x"', '[]']) {
      const res = await fetch(`${api}/1/envelope`, {
        method: 'POST',
        body: ['{}', '{"type":"event"}', body, '{"type":"log"}', body, '{"type":"span"}', body, '{"type":"transaction"}', body, '{"type":"replay_event"}', body].join('\n'),
      })
      expect(res.status, body).toBe(200)
    }
    expect((await get('/stats')).body).toMatchObject({ eventCount: 0, logCount: 0, replayCount: 0, vitalSampleCount: 0 })
    // a valid item next to an invalid one is still ingested
    const res = await postEnvelope('1', {}, [[{ type: 'event' }, 'null'], [{ type: 'event' }, { message: '有效的事件', level: 'info' }]])
    expect(res.status).toBe(200)
    expect((await get('/events')).body.map((e) => e.title)).toEqual(['有效的事件'])
  })

  test('envelope 標頭或 item 標頭不是物件時回 400', async () => {
    for (const body of ['null\n{"type":"event"}\n{}', '123', '[]\n', '{}\nnull\n{}', '{}\n[]\n{}', '{}\n"x"\n{}']) {
      const res = await fetch(`${api}/1/envelope`, { method: 'POST', body })
      expect(res.status, body).toBe(400)
      expect((await res.json()).error).toMatch(/^Invalid envelope: (envelope|item) header is not an object$/)
    }
    expect((await get('/events')).body).toEqual([])
  })

  test('MOCK_SENTRY_SOURCEMAPS 關閉時保留瀏覽器回報的行號', async () => {
    sourceMapOptions.enabled = false
    try {
      const event = await sendError()
      const { body } = await get(`/events/${event.event_id}`)
      expect(body.exceptions[0].frames[0]).toEqual({ function: 'throwTestError', filename: appUrl(), lineno: 3, colno: 5, inApp: true })
      expect((await get('/issues')).body[0].culprit).toBe('throwTestError · src/App.vue:3')
    } finally {
      sourceMapOptions.enabled = true
    }
  })

  test('CORS：OPTIONS 回 204 並帶允許標頭', async () => {
    const res = await fetch(`${api}/1/envelope`, { method: 'OPTIONS' })
    expect(res.status).toBe(204)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
  })
})

describe('檢視 API', () => {
  test('GET /api/health', async () => {
    expect((await get('/health')).body).toEqual({ ok: true })
  })

  test('GET /api/events 列表不含 raw 與 breadcrumbs', async () => {
    await sendError()
    const { body } = await get('/events')
    expect(body).toHaveLength(1)
    expect(body[0]).toMatchObject({ projectId: '1', level: 'error', breadcrumbCount: 0 })
    expect(body[0]).not.toHaveProperty('raw')
    expect(body[0]).not.toHaveProperty('exceptions')
  })

  test('GET /api/events/:id 含 replayAvailable；不存在回 404', async () => {
    const event = await sendError('1', { tags: { replayId: 'r1' } })
    expect((await get(`/events/${event.event_id}`)).body.replayAvailable).toBe(false)
    await sendReplay('1', 'r1', event.event_id)
    expect((await get(`/events/${event.event_id}`)).body.replayAvailable).toBe(true)
    expect((await get('/events/nope')).status).toBe(404)
  })

  test('GET /api/issues 合併同類錯誤，culprit 顯示 App.vue:87', async () => {
    await sendError('1', { tags: { replayId: 'r1' } })
    await sendError('1', { tags: { replayId: 'r2' } })
    const { body } = await get('/issues')
    expect(body).toHaveLength(1)
    expect(body[0]).toMatchObject({
      count: 2,
      userCount: 2,
      culprit: 'throwTestError · src/App.vue:87',
      groupTitle: 'Error: 華容道測試錯誤（第 <n> 步）',
      replayIds: ['r2', 'r1'],
    })
    expect(body[0].trend).toHaveLength(12)
    expect(body[0].trend.at(-1)).toBe(2)
  })

  test('GET /api/issues/:id 含事件與 replay 摘要；不存在回 404', async () => {
    const event = await sendError('1', { tags: { replayId: 'r1' } })
    await sendReplay('1', 'r1', event.event_id)
    const [issue] = (await get('/issues')).body
    const { body } = await get(`/issues/${issue.id}`)
    expect(body.events.map((e) => e.id)).toEqual([event.event_id])
    expect(body.replays).toHaveLength(1)
    expect(body.replays[0]).toMatchObject({ id: 'r1', segmentCount: 1, eventCount: 2, durationMs: 2000 })
    expect((await get('/issues/nope')).status).toBe(404)
  })

  test('GET /api/replays 與 /api/replays/:id（zlib 壓縮的片段）；不存在回 404', async () => {
    await sendReplay('1', 'r1')
    await sendReplay('2', 'r2')
    const list = (await get('/replays')).body
    expect(list.map((r) => r.id)).toEqual(['r2', 'r1'])
    const { body } = await get('/replays/r1')
    expect(body).toMatchObject({ id: 'r1', urls: ['http://localhost:5174/'] })
    expect(body.events.map((e) => e.type)).toEqual([4, 3])
    expect((await get('/replays/nope')).status).toBe(404)
  })

  test('GET /api/vitals：span streaming 與 transaction 的 p75 與評等', async () => {
    await sendVitals()
    const { body } = await get('/vitals')
    expect(Object.keys(body.definitions)).toEqual(['lcp', 'inp', 'cls', 'fcp', 'ttfb'])
    const home = body.pages.find((p) => p.page === '/')
    expect(home.vitals.fcp).toEqual({ p75: 900, count: 1, rating: 'good' })
    expect(home.vitals.ttfb.rating).toBe('poor')
    // the standalone LCP span is attributed to its pageload's page
    expect(home.vitals.lcp).toMatchObject({ p75: 3000, rating: 'needs-improvement' })
    expect(body.pages.find((p) => p.page === '/cart').vitals.lcp.p75).toBe(1000)
    expect(body.samples).toHaveLength(4)
  })

  test('GET /api/logs 攤平 attribute，最新的在前', async () => {
    await sendLogs()
    const { body } = await get('/logs')
    expect(body.map((l) => l.level)).toEqual(['warn', 'info'])
    expect(body[1]).toMatchObject({ message: '選取 兵', replayId: 'r1', attributes: { category: 'game.select' } })
  })

  test('GET /api/stats 與 ?project= 只算該專案', async () => {
    await sendError('1')
    await sendError('2')
    await postEnvelope('2', {}, [[{ type: 'event' }, { message: '訂單已送出', level: 'info' }]])
    await sendLogs('2')
    await sendReplay('2', 'r9')
    await sendVitals('1')

    const all = (await get('/stats')).body
    expect(all).toMatchObject({ eventCount: 3, issueCount: 3, replayCount: 1, logCount: 2, vitalSampleCount: 4, projects: ['1', '2'] })
    expect(all.byLevel).toEqual({ error: 2, info: 1 })
    expect(all.timeline).toHaveLength(30)
    expect(all.recentEventCount).toBe(3)
    expect(all.longestReplayMs).toBe(2000)

    const p2 = (await get('/stats?project=2')).body
    expect(p2).toMatchObject({ eventCount: 2, issueCount: 2, errorIssueCount: 1, replayCount: 1, logCount: 2, vitalSampleCount: 0 })
    expect(p2.topIssues.map((i) => i.projectId)).toEqual(['2', '2'])
    // the project list always covers every project
    expect(p2.projects).toEqual(['1', '2'])
  })
})

describe('匯出', () => {
  test('GET /api/export/events 含 raw，以附件下載', async () => {
    await sendError()
    const { headers, body } = await get('/export/events')
    expect(headers.get('content-disposition')).toMatch(/^attachment; filename="mock-sentry-events-.+\.json"$/)
    expect(body[0].raw.exception.values[0].type).toBe('Error')
  })

  test('GET /api/export/logs', async () => {
    await sendLogs()
    const { headers, body } = await get('/export/logs')
    expect(headers.get('content-disposition')).toMatch(/mock-sentry-logs-/)
    expect(body).toHaveLength(2)
  })

  test('GET /api/export 全部資料，格式同磁碟快照', async () => {
    await sendError()
    await sendReplay()
    const { headers, body } = await get('/export')
    expect(headers.get('content-disposition')).toMatch(/mock-sentry-all-/)
    expect(body).toMatchObject({ version: 1, events: [expect.any(Object)], logs: [], vitalSamples: [], segmentPages: [] })
    expect(body.replays[0].segments[0][0]).toBe(0)
  })
})

describe('清除與即時更新', () => {
  test('DELETE /api/events 清空事件、日誌、replay 與 Web Vitals', async () => {
    await sendError()
    await sendLogs()
    await sendReplay()
    await sendVitals()
    expect((await fetch(`${api}/events`, { method: 'DELETE' })).status).toBe(204)
    expect((await get('/stats')).body).toMatchObject({ eventCount: 0, logCount: 0, replayCount: 0, vitalSampleCount: 0 })
    expect((await get('/vitals')).body.pages).toEqual([])
  })

  test('GET /api/stream 連上後收到新資料與清除的推送', async () => {
    const controller = new AbortController()
    const res = await fetch(`${api}/stream`, { signal: controller.signal })
    expect(res.headers.get('content-type')).toMatch(/text\/event-stream/)
    expect(res.headers.get('x-accel-buffering')).toBe('no')
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let received = ''
    const until = async (pattern) => {
      while (!pattern.test(received)) {
        const { value, done } = await reader.read()
        if (done) throw new Error('stream ended')
        received += decoder.decode(value)
      }
    }
    await until(/: connected/)
    await sendError()
    await sendLogs()
    await fetch(`${api}/events`, { method: 'DELETE' })
    await until(/"kind":"cleared"/)
    const kinds = [...received.matchAll(/"kind":"(\w+)"/g)].map((m) => m[1])
    expect(kinds).toEqual(['events', 'logs', 'cleared'])
    controller.abort()
  })
})
