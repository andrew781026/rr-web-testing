/**
 * Source map 還原 stack frame（mock-sentry/server/sourcemaps.js）的正面與反面案例。
 *
 * - 正面：華容道、storefront 的 dev server（Vite 的 inline source map）與華容道正式建置版（vite build 的 .map、
 *   壓縮過的函式名）送出的錯誤，frame 換回原始碼位置並顯示在 Issue 詳情；另以測試內的 fixture server 驗證
 *   各種 sourceMappingURL 寫法。
 * - 反面：以 API 直接 POST envelope，frame 指向測試內 server 提供的各種失敗情況（不存在、沒有 map、壞掉的 map、
 *   逾時、轉址、過大、非同 origin、metadata host、非 http），確認事件照常存入、frame 保留原值，且伺服器沒有去抓
 *   不該抓的網址（以 fixture server 的請求計數驗證）。`MOCK_SENTRY_SOURCEMAPS=0` 與
 *   `MOCK_SENTRY_SOURCEMAP_ORIGINS` 需要不同設定的 mock-sentry，測試內另起實例（隨機埠）並在結束時關閉。
 *
 * 反面案例用 API 層級的測試：瀏覽器裡的 SDK 只會回報實際載入的腳本，無法讓它回報「不存在的腳本」或「內網網址」，
 * 所以直接 POST SDK 格式的 envelope；畫面顯示的部分仍開 Issue 詳情檢查。
 */
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { createServer as createNetServer } from 'node:net'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import { HUARONGDAO, MOCK_SENTRY_API, MOCK_SENTRY_PORT, MOCK_SENTRY_UI, STOREFRONT } from '../urls'
import { about, clearEvents, snap, waitForApi, waitForEvent } from './helpers'

const repo = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url))

/** 1-based line of the first line in `file` containing `needle` (so the tests follow the source if it moves). */
function lineOf(file: string, needle: string) {
  const index = readFileSync(repo(file), 'utf8').split('\n').findIndex((l) => l.includes(needle))
  expect(index, `${file} 裡找不到「${needle}」`).toBeGreaterThanOrEqual(0)
  return index + 1
}

// ---------------------------------------------------------------------------------------------
// API shapes
// ---------------------------------------------------------------------------------------------

interface Frame {
  function: string | null
  filename: string | null
  lineno: number | null
  colno: number | null
  inApp: boolean
  generated?: { filename: string | null; lineno: number | null; colno: number | null; function: string | null }
}
interface EventDetail {
  id: string
  issueId: string
  title: string
  exceptions: { type: string | null; value: string | null; frames: Frame[] }[]
  raw: { exception?: { values: { stacktrace?: { frames: Record<string, unknown>[] } }[] } }
}
interface Issue {
  id: string
  title: string
  culprit: string | null
  count: number
}

/** Newest frame in the app's own code (not node_modules / Vite's pre-bundled deps). */
const appFrame = (e: EventDetail) =>
  e.exceptions[0].frames.find((f) => f.inApp && !/node_modules|\.vite\/deps/.test(f.filename ?? ''))!

async function eventDetail(request: APIRequestContext, id: string, base = MOCK_SENTRY_API): Promise<EventDetail> {
  const res = await request.get(`${base}/api/events/${id}`)
  expect(res.status(), `GET /api/events/${id}`).toBe(200)
  return res.json()
}

async function issueOf(request: APIRequestContext, issueId: string): Promise<Issue> {
  const issues: Issue[] = await (await request.get(`${MOCK_SENTRY_API}/api/issues`)).json()
  const issue = issues.find((i) => i.id === issueId)
  expect(issue, `issue ${issueId}`).toBeTruthy()
  return issue!
}

// ---------------------------------------------------------------------------------------------
// Sending events like the SDK does
// ---------------------------------------------------------------------------------------------

const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('')

interface RawFrame {
  filename?: string
  abs_path?: string
  function?: string
  lineno?: number
  colno?: number
  in_app?: boolean
}

/** A browser-SDK error event; frames oldest first, as the SDK sends them. */
function errorEvent(pageUrl: string, frames: RawFrame[], extra: Record<string, unknown> = {}) {
  return {
    event_id: hex(32),
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: 'error',
    request: { url: pageUrl },
    exception: { values: [{ type: 'TypeError', value: `sourcemap e2e ${hex(6)}`, stacktrace: { frames } }] },
    ...extra,
  }
}

const frameAt = (url: string, lineno = 1, colno = 14, fn = 'a'): RawFrame => ({
  filename: url,
  abs_path: url,
  function: fn,
  lineno,
  colno,
  in_app: true,
})

/**
 * POST one event as an envelope; returns the response and how long the server took (source maps are
 * resolved before it answers, so the event is stored once this returns).
 */
async function ingest(request: APIRequestContext, event: { event_id: string }, base = MOCK_SENTRY_API, project = '1') {
  const body =
    `${JSON.stringify({ event_id: event.event_id, sent_at: new Date().toISOString() })}\n` +
    `${JSON.stringify({ type: 'event' })}\n${JSON.stringify(event)}\n`
  const started = Date.now()
  const res = await request.post(`${base}/api/${project}/envelope`, {
    data: body,
    headers: { 'content-type': 'text/plain;charset=UTF-8' },
    timeout: 20_000,
  })
  const ms = Date.now() - started
  expect(res.status(), `POST envelope → ${await res.text()}`).toBe(200)
  return { res, ms }
}

/** The stored frame is exactly what the browser reported: nothing mapped, no `generated`. */
function expectUnmapped(frame: Frame, raw: RawFrame) {
  expect(frame).toMatchObject({ filename: raw.filename ?? null, lineno: raw.lineno ?? null, colno: raw.colno ?? null, function: raw.function ?? null })
  expect(frame.generated).toBeUndefined()
}

// ---------------------------------------------------------------------------------------------
// Fixture HTTP server: scripts and source maps the tests control, with a request counter
// ---------------------------------------------------------------------------------------------

type Handler = (req: IncomingMessage, res: ServerResponse) => void

interface Fixture {
  origin: string
  route(path: string, handler: Handler): void
  /** Requests received for exactly `path`. */
  hits(path: string): number
  /** Requests received for any path under `prefix` (each test uses its own prefix). */
  hitsUnder(prefix: string): number
  close(): Promise<void>
}

async function startFixture(): Promise<Fixture> {
  const routes = new Map<string, Handler>()
  const hits = new Map<string, number>()
  const server: Server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname
    hits.set(path, (hits.get(path) ?? 0) + 1)
    const handler = routes.get(path)
    if (handler) handler(req, res)
    else res.writeHead(404, { 'content-type': 'text/plain' }).end('not found')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as { port: number }
  return {
    origin: `http://127.0.0.1:${port}`,
    route: (path, handler) => void routes.set(path, handler),
    hits: (path) => hits.get(path) ?? 0,
    hitsUnder: (prefix) => [...hits].reduce((sum, [p, n]) => (p.startsWith(`${prefix}/`) ? sum + n : sum), 0),
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      }),
  }
}

const send = (body: string, type = 'application/javascript', headers: Record<string, string> = {}): Handler => (_req, res) => {
  res.writeHead(200, { 'content-type': type, ...headers }).end(body)
}

// --- a tiny source map writer (Base64 VLQ), so the fixtures need no dependency ---

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function vlq(n: number) {
  let v = n < 0 ? (-n << 1) | 1 : n << 1
  let out = ''
  do {
    let digit = v & 31
    v >>>= 5
    if (v > 0) digit |= 32
    out += B64[digit]
  } while (v > 0)
  return out
}

/** The "original" file: the throw is on line 5, inside `chargeCard`. */
const ORIGINAL_SOURCE = [
  '// payment.ts（e2e fixture）',
  "import { api } from './api'",
  '',
  'export function chargeCard(amount: number) {',
  "  throw new Error('card declined ' + amount)",
  '}',
  '',
].join('\n')
const ORIGINAL_LINE = 5
const ORIGINAL_COL = 3
/** "Minified" output: everything on line 1, the function renamed to `a`. */
const MINIFIED = 'function a(n){throw new Error("card declined "+n)}'

/** A v3 map sending every column of generated line 1 to payment.ts line 5, column 3. */
function fixtureMap(sources = ['../src/payment.ts']) {
  return JSON.stringify({
    version: 3,
    file: 'min.js',
    sources,
    sourcesContent: [ORIGINAL_SOURCE],
    names: [],
    mappings: [0, 0, ORIGINAL_LINE - 1, ORIGINAL_COL - 1].map(vlq).join(''),
  })
}

let fixture: Fixture
/** a second origin: anything the server fetches from it is counted (it should fetch nothing) */
let other: Fixture

test.beforeAll(async () => {
  fixture = await startFixture()
  other = await startFixture()
})
test.afterAll(async () => {
  await fixture?.close()
  await other?.close()
})
test.beforeEach(async ({ request }) => {
  await clearEvents(request)
})

/** A unique path prefix per test, so cached maps (60 s, failures 5 s) never leak between tests. */
const scope = () => `/t-${hex(8)}`

// ---------------------------------------------------------------------------------------------
// Another mock-sentry instance with different settings (random port, memory only)
// ---------------------------------------------------------------------------------------------

async function freePort() {
  return new Promise<number>((resolve) => {
    const s = createNetServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number }
      s.close(() => resolve(port))
    })
  })
}

interface Instance {
  base: string
  output: () => string
  stop: () => Promise<void>
}

async function startMockSentry(env: Record<string, string>): Promise<Instance> {
  const port = await freePort()
  let output = ''
  const child: ChildProcess = spawn(process.execPath, ['server/index.js'], {
    cwd: repo('mock-sentry'),
    env: { ...process.env, ...env, PORT: String(port), MOCK_SENTRY_PERSIST: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  child.stdout!.on('data', (d) => (output += d))
  child.stderr!.on('data', (d) => (output += d))
  const base = `http://127.0.0.1:${port}`
  const stop = async () => {
    if (child.exitCode != null) return
    const exited = new Promise((resolve) => child.once('exit', resolve))
    child.kill('SIGTERM')
    await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))])
    if (child.exitCode == null) child.kill('SIGKILL')
  }
  try {
    await expect
      .poll(async () => (await fetch(`${base}/api/health`).catch(() => null))?.ok ?? false, {
        message: `mock-sentry (${JSON.stringify(env)}) did not start:\n${output}`,
        timeout: 15_000,
      })
      .toBe(true)
  } catch (err) {
    await stop()
    throw err
  }
  return { base, output: () => output, stop }
}

// =============================================================================================
// 正面：實際的 app（Vite dev server）
// =============================================================================================

test.describe('正面：dev server 的錯誤換回原始碼位置', () => {
  test('華容道的測試錯誤換回 src/App.vue 的 throw 行', about('在華容道按「送出測試錯誤」，確認 API 的最上層專案 frame 與 Issue 的 culprit 都是 throwTestError · src/App.vue:87（行號由原始碼讀出，並確認仍是介紹影片引用的第 87 行）、frame 保留瀏覽器回報的位置（generated）、原始 raw 不變，Issue 詳情的 Stack Trace 顯示 App.vue:87，滑過檔名的 title 是「建置後的位置：…」。'), async ({ page, request }) => {
    const line = lineOf('huarongdao/src/App.vue', 'throw new Error(`華容道測試錯誤')
    expect(line, 'remotion 影片引用 App.vue 第 87 行').toBe(87)

    await page.goto(HUARONGDAO)
    await page.getByRole('button', { name: '送出測試錯誤' }).click()
    const event = await eventDetail(request, (await waitForEvent(request, /華容道測試錯誤/)).id)

    const top = appFrame(event)
    expect(top).toMatchObject({ function: 'throwTestError', lineno: line })
    expect(new URL(top.filename!).pathname).toBe('/src/App.vue')
    expect(top.generated, '保留瀏覽器回報的位置').toMatchObject({ filename: expect.stringContaining('/src/App.vue') })
    expect(top.generated!.lineno).not.toBe(line)
    // raw is what the SDK sent: the compiled module's line, not the mapped one
    const rawFrames = event.raw.exception!.values.at(-1)!.stacktrace!.frames
    expect(rawFrames.some((f) => f.lineno === top.generated!.lineno && f.colno === top.generated!.colno)).toBe(true)
    expect(rawFrames.every((f) => !('generated' in f))).toBe(true)
    expect((await issueOf(request, event.issueId)).culprit).toBe(`throwTestError · src/App.vue:${line}`)

    await page.goto(`${MOCK_SENTRY_UI}/issues/${event.issueId}?event=${event.id}`)
    await expect(page.locator('.issue-head__culprit')).toHaveText(`throwTestError · src/App.vue:${line}`)
    const frame = page.locator('.stack__frame--app')
    await expect(frame.locator('code')).toHaveText('throwTestError')
    await expect(frame.locator('.stack__file')).toHaveText(new RegExp(`^/src/App\\.vue:${line}:\\d+$`))
    await expect(frame.locator('.stack__file')).toHaveAttribute(
      'title',
      `建置後的位置：/src/App.vue:${top.generated!.lineno}:${top.generated!.colno}`,
    )
    await frame.scrollIntoViewIfNeeded()
    await snap(page, '華容道 dev：culprit 與 Stack Trace 顯示 src/App.vue:87')
  })

  test('storefront 的付款失敗換回 CheckoutView.vue 的 throw 行', about('在 storefront 加入商品後於結帳頁按「模擬付款失敗」，確認專案 2 的事件最上層專案 frame 與 culprit 為 simulatePaymentFailure · src/views/CheckoutView.vue 的 throw 行（行號由原始碼讀出），Issue 詳情的 Stack Trace 顯示同一行並附建置後位置的 title。'), async ({ page, request }) => {
    const line = lineOf('storefront/src/views/CheckoutView.vue', 'throw new Error(`付款失敗')

    await page.goto(STOREFRONT)
    await page.locator('[data-product="mug"]').getByRole('button', { name: '加入購物車' }).click()
    await page.getByRole('link', { name: /購物車/ }).click()
    await page.getByRole('link', { name: '前往結帳' }).click()
    await page.getByRole('button', { name: '模擬付款失敗' }).click()
    const event = await eventDetail(request, (await waitForEvent(request, /付款失敗/)).id)
    expect((await (await request.get(`${MOCK_SENTRY_API}/api/events`)).json())[0].projectId).toBe('2')

    const top = appFrame(event)
    expect(top).toMatchObject({ function: 'simulatePaymentFailure', lineno: line })
    expect(new URL(top.filename!).pathname).toBe('/src/views/CheckoutView.vue')
    expect(top.generated?.lineno).not.toBe(line)
    expect((await issueOf(request, event.issueId)).culprit).toBe(`simulatePaymentFailure · src/views/CheckoutView.vue:${line}`)

    await page.goto(`${MOCK_SENTRY_UI}/issues/${event.issueId}?event=${event.id}`)
    await expect(page.locator('.issue-head__culprit')).toHaveText(`simulatePaymentFailure · src/views/CheckoutView.vue:${line}`)
    const file = page.locator('.stack__frame--app .stack__file')
    await expect(file).toHaveText(new RegExp(`^/src/views/CheckoutView\\.vue:${line}:\\d+$`))
    await expect(file).toHaveAttribute('title', /^建置後的位置：\/src\/views\/CheckoutView\.vue:\d+:\d+$/)
    await file.scrollIntoViewIfNeeded()
    await snap(page, 'storefront dev：Stack Trace 顯示 CheckoutView.vue 的 throw 行')
  })

  test('同一錯誤送多次仍合併成一個 issue，每筆都換回同一行', about('在華容道第 0 步送出測試錯誤、移動一步再送一次（訊息不同，避開 Dedupe），確認兩筆事件屬於同一個 Issue（次數 2），兩筆的專案 frame 都是 App.vue 的 throw 行，Issues 列表只有一列。'), async ({ page, request }) => {
    const line = lineOf('huarongdao/src/App.vue', 'throw new Error(`華容道測試錯誤')
    await page.goto(HUARONGDAO)
    await page.getByRole('button', { name: '送出測試錯誤' }).click()
    await waitForEvent(request, /第 0 步/)
    await page.locator('[data-piece="soldier3"]').click()
    await page.keyboard.press('ArrowRight')
    await page.getByRole('button', { name: '送出測試錯誤' }).click()
    await waitForEvent(request, /第 1 步/)

    const events: { id: string; issueId: string }[] = await (await request.get(`${MOCK_SENTRY_API}/api/events`)).json()
    expect(events).toHaveLength(2)
    expect(events[0].issueId).toBe(events[1].issueId)
    for (const e of events) expect(appFrame(await eventDetail(request, e.id))).toMatchObject({ function: 'throwTestError', lineno: line })
    expect((await issueOf(request, events[0].issueId)).count).toBe(2)

    await page.goto(`${MOCK_SENTRY_UI}/issues`)
    const row = page.getByTestId('issue-row').filter({ hasText: /華容道測試錯誤/ })
    await expect(row).toHaveCount(1)
    await expect(row.getByTestId('issue-count')).toHaveText('2')
    await snap(page, 'Issues 列表：兩次測試錯誤合併成一列')
  })

  test('captureMessage 的分組與標題不受影響', about('在華容道按「回報目前狀態」，重新載入頁面後再按一次（訊息完全相同，換一個 SDK client 避開 Dedupe），確認 captureMessage 事件的標題仍是訊息本身、SDK 附上的 stack trace 也換回 reportState 的 captureMessage 行，兩筆依訊息合併成同一個 Issue（次數 2）。'), async ({ page, request }) => {
    await page.goto(HUARONGDAO)
    await page.getByRole('button', { name: '回報目前狀態' }).click()
    await waitForEvent(request, '華容道目前狀態回報')
    // the message is identical, so Dedupe would drop a second one from the same SDK client
    await page.reload()
    await page.getByRole('button', { name: '回報目前狀態' }).click()
    const issue = await waitForApi(
      request,
      '/api/issues',
      (issues: Issue[]) => issues.find((i) => i.title === '華容道目前狀態回報' && i.count === 2),
      'the two state reports never grouped into one issue',
    )
    const events: { id: string; issueId: string; title: string }[] = await (await request.get(`${MOCK_SENTRY_API}/api/events`)).json()
    expect(events.every((e) => e.issueId === issue.id && e.title === '華容道目前狀態回報')).toBe(true)
    // the SDK attaches a synthetic stack trace to messages; it is mapped like any other, but the
    // exception has no type, so grouping stays by message and the title is the message itself
    const line = lineOf('huarongdao/src/App.vue', "Sentry.captureMessage('華容道目前狀態回報'")
    for (const e of events) {
      const detail = await eventDetail(request, e.id)
      expect(detail.exceptions[0]?.type ?? null).toBeNull()
      expect(appFrame(detail)).toMatchObject({ function: 'reportState', lineno: line })
    }
    expect(issue.culprit).toBe(`reportState · src/App.vue:${line}`)

    await page.goto(`${MOCK_SENTRY_UI}/issues`)
    const row = page.getByTestId('issue-row').filter({ hasText: '華容道目前狀態回報' })
    await expect(row).toHaveCount(1)
    await expect(row.getByTestId('issue-count')).toHaveText('2')
    await snap(page, 'Issues 列表：captureMessage 依訊息合併')
  })
})

// =============================================================================================
// 正面：各種 sourceMappingURL 寫法（fixture server）
// =============================================================================================

test.describe('正面：fixture 腳本的 source map', () => {
  const variants: { name: string; setup: (dir: string) => void }[] = [
    {
      name: '相對路徑的 .map（sourceMappingURL 註解）',
      setup: (dir) => {
        fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
        fixture.route(`${dir}/assets/min.js.map`, send(fixtureMap(), 'application/json'))
      },
    },
    {
      name: '同 origin 的絕對網址 .map',
      setup: (dir) => {
        fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=${fixture.origin}${dir}/maps/min.map\n`))
        fixture.route(`${dir}/maps/min.map`, send(fixtureMap(['../src/payment.ts']), 'application/json'))
      },
    },
    {
      name: 'inline data URL（Vite dev server 的寫法）',
      setup: (dir) => {
        const inline = Buffer.from(fixtureMap()).toString('base64')
        fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=data:application/json;base64,${inline}\n`))
      },
    },
    {
      name: 'SourceMap 回應標頭',
      setup: (dir) => {
        fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n`, 'application/javascript', { SourceMap: 'min.js.map' }))
        fixture.route(`${dir}/assets/min.js.map`, send(fixtureMap(), 'application/json'))
      },
    },
    {
      name: '沒有註解時找 <腳本>.map',
      setup: (dir) => {
        fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n`))
        fixture.route(`${dir}/assets/min.js.map`, send(fixtureMap(), 'application/json'))
      },
    },
  ]

  for (const { name, setup } of variants) {
    test(`還原 frame：${name}`, about(`fixture 腳本是壓縮成一行、函式名改成 a 的程式，source map 以「${name}」提供；以 API 送出指向它的錯誤，確認 frame 換回 src/payment.ts 第 ${ORIGINAL_LINE} 行、函式名依 sourcesContent 還原成 chargeCard，generated 保留原位置，raw 不變。`), async ({ request }) => {
      const dir = scope()
      setup(dir)
      const scriptUrl = `${fixture.origin}${dir}/assets/min.js`
      const raw = frameAt(scriptUrl)
      const event = errorEvent(`${fixture.origin}${dir}/`, [raw])
      await ingest(request, event)

      const detail = await eventDetail(request, event.event_id)
      expect(detail.exceptions[0].frames[0]).toEqual({
        function: 'chargeCard',
        filename: `${fixture.origin}${dir}/src/payment.ts`,
        lineno: ORIGINAL_LINE,
        colno: ORIGINAL_COL,
        inApp: true,
        generated: { filename: scriptUrl, lineno: 1, colno: 14, function: 'a' },
      })
      expect(detail.raw.exception!.values[0].stacktrace!.frames[0]).toEqual(raw)
      expect(fixture.hits(`${dir}/assets/min.js`)).toBe(1)
    })
  }

  test('還原後的 frame 顯示在 Issue 詳情，匯出與 raw 保留原始內容', about('送出指向 fixture 腳本的錯誤後開 Issue 詳情，確認 culprit 與 Stack Trace 顯示 chargeCard · src/payment.ts:5、title 為建置後位置；/api/export/events 的 raw 仍是瀏覽器回報的 a · min.js:1:14；同一腳本的第二個事件用快取（腳本只抓一次）。'), async ({ page, request }) => {
    const dir = scope()
    fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
    fixture.route(`${dir}/assets/min.js.map`, send(fixtureMap(), 'application/json'))
    const scriptUrl = `${fixture.origin}${dir}/assets/min.js`
    const event = errorEvent(`${fixture.origin}${dir}/`, [frameAt(scriptUrl)])
    await ingest(request, event)
    await ingest(request, errorEvent(`${fixture.origin}${dir}/`, [frameAt(scriptUrl)]))
    expect(fixture.hits(`${dir}/assets/min.js`), '60 秒快取：第二個事件不再抓腳本').toBe(1)
    expect(fixture.hits(`${dir}/assets/min.js.map`)).toBe(1)

    const exported: { id: string; raw: EventDetail['raw'] }[] = await (await request.get(`${MOCK_SENTRY_API}/api/export/events`)).json()
    const rawFrame = exported.find((e) => e.id === event.event_id)!.raw.exception!.values[0].stacktrace!.frames[0]
    expect(rawFrame).toMatchObject({ function: 'a', lineno: 1, colno: 14, filename: scriptUrl })
    expect(rawFrame).not.toHaveProperty('generated')

    const { issueId } = await eventDetail(request, event.event_id)
    expect((await issueOf(request, issueId)).count).toBe(2)
    await page.goto(`${MOCK_SENTRY_UI}/issues/${issueId}?event=${event.event_id}`)
    await expect(page.locator('.issue-head__culprit')).toHaveText(`chargeCard · ${dir.slice(1)}/src/payment.ts:${ORIGINAL_LINE}`)
    const frame = page.locator('.stack__frame--app')
    await expect(frame.locator('code')).toHaveText('chargeCard')
    await expect(frame.locator('.stack__file')).toHaveText(`${dir}/src/payment.ts:${ORIGINAL_LINE}:${ORIGINAL_COL}`)
    await expect(frame.locator('.stack__file')).toHaveAttribute('title', `建置後的位置：${dir}/assets/min.js:1:14`)
    await snap(page, 'fixture：壓縮函式名 a 還原成 chargeCard')
  })
})

// =============================================================================================
// 正面：正式建置版（vite build，壓縮過的 bundle 與 .map）
// =============================================================================================

test.describe('正面：華容道正式建置版', () => {
  test.describe.configure({ mode: 'serial' })

  const outRoot = repo('huarongdao/node_modules/.e2e-sourcemaps')
  const buildA = join(outRoot, 'a')
  const buildB = join(outRoot, 'b')
  const buildNoMaps = join(outRoot, 'no-maps')
  /** the static server serves this directory; a test switches it to simulate a redeploy */
  let root = buildA
  let site: { origin: string; close: () => Promise<void> }
  let siteNoMaps: { origin: string; close: () => Promise<void> }

  const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.map': 'application/json', '.svg': 'image/svg+xml' }

  /** A static server like the apps' nginx (`try_files $uri $uri/ /index.html`): a missing .map gets index.html. */
  async function serve(dir: () => string) {
    const server = createServer((req, res) => {
      const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
      let file = join(dir(), path)
      if (!file.startsWith(dir()) || !existsSync(file) || statSync(file).isDirectory()) file = join(dir(), 'index.html')
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as { port: number }
    return {
      origin: `http://127.0.0.1:${port}`,
      close: () => new Promise<void>((resolve) => (server.closeAllConnections(), server.close(() => resolve()))),
    }
  }

  const build = (outDir: string, dsnKey: string) =>
    promisify(execFile)(join(repo('huarongdao'), 'node_modules/.bin/vite'), ['build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'warn'], {
      cwd: repo('huarongdao'),
      env: { ...process.env, VITE_BASE: '/', VITE_SENTRY_DSN: `http://${dsnKey}@localhost:${MOCK_SENTRY_PORT}/1` },
    })

  const bundleOf = (dir: string) => readdirSync(join(dir, 'assets')).find((f) => /^index-.*\.js$/.test(f))!

  test.beforeAll(async () => {
    test.setTimeout(240_000)
    rmSync(outRoot, { recursive: true, force: true })
    // two deploys of the same code whose bundles differ (another DSN key), so their file hashes differ
    // one after the other: Vite refuses a second concurrent build of the same project (build lock)
    await build(buildA, 'public')
    await build(buildB, 'redeploy')
    cpSync(buildA, buildNoMaps, { recursive: true, filter: (src) => !src.endsWith('.map') })
    site = await serve(() => root)
    // another origin, so its scripts don't share the cached map of build A
    siteNoMaps = await serve(() => buildNoMaps)
  })
  test.afterAll(async () => {
    await site?.close()
    await siteNoMaps?.close()
    rmSync(outRoot, { recursive: true, force: true })
  })

  /** events already looked at, so the next throw doesn't pick an earlier one up again */
  const seen = new Set<string>()

  /** Opens the build served at `origin`, presses「送出測試錯誤」and returns the new event. */
  async function nextEvent(page: Page, request: APIRequestContext, origin: string) {
    await page.goto(`${origin}/`)
    await page.getByRole('button', { name: '送出測試錯誤' }).click()
    const found = await waitForApi(
      request,
      '/api/events',
      (events: { id: string; title: string }[]) => events.find((e) => /華容道測試錯誤/.test(e.title) && !seen.has(e.id)),
      `no new test error from ${origin}`,
    )
    seen.add(found.id)
    return eventDetail(request, found.id)
  }


  test('壓縮過的 bundle 換回 App.vue:87 並還原函式名', about('以 vite build 建出華容道正式版（壓縮、.map 放在 bundle 旁），用靜態伺服器提供後按「送出測試錯誤」，確認 frame 從 assets/index-<hash>.js 換回 src/App.vue 第 87 行，壓縮過的函式名依 sourcesContent 還原成 throwTestError，culprit 與 Stack Trace 顯示 App.vue:87、title 為 bundle 的位置。'), async ({ page, request }) => {
    const line = lineOf('huarongdao/src/App.vue', 'throw new Error(`華容道測試錯誤')
    root = buildA
    const event = await nextEvent(page, request, site.origin)
    const top = appFrame(event)
    expect(top).toMatchObject({ function: 'throwTestError', lineno: line, filename: `${site.origin}/src/App.vue` })
    expect(top.generated!.filename).toBe(`${site.origin}/assets/${bundleOf(buildA)}`)
    expect(top.generated!.function, '瀏覽器回報的是壓縮過的名字').not.toBe('throwTestError')
    expect((await issueOf(request, event.issueId)).culprit).toBe(`throwTestError · src/App.vue:${line}`)

    await page.goto(`${MOCK_SENTRY_UI}/issues/${event.issueId}?event=${event.id}`)
    await expect(page.locator('.issue-head__culprit')).toHaveText(`throwTestError · src/App.vue:${line}`)
    const file = page.locator('.stack__frame--app .stack__file')
    await expect(file).toHaveText(new RegExp(`^/src/App\\.vue:${line}:\\d+$`))
    await expect(file).toHaveAttribute('title', new RegExp(`^建置後的位置：/assets/${bundleOf(buildA).replace('.', '\\.')}:\\d+:\\d+$`))
    await file.scrollIntoViewIfNeeded()
    await snap(page, '正式建置版：bundle 的 frame 換回 App.vue:87')
  })

  test('重新部署（不同 hash）的同一錯誤合併到同一個 issue', about('依序在兩個 bundle hash 不同的正式建置版（同一個網址，模擬重新部署）各送出一次測試錯誤，確認兩筆的 generated 檔名不同、還原後都是 throwTestError · src/App.vue:87，並合併成同一個 Issue（次數 2）。'), async ({ page, request }) => {
    expect(bundleOf(buildA)).not.toBe(bundleOf(buildB))
    root = buildA
    const first = await nextEvent(page, request, site.origin)
    root = buildB
    const second = await nextEvent(page, request, site.origin)
    expect(appFrame(first).generated!.filename).toContain(bundleOf(buildA))
    expect(appFrame(second).generated!.filename).toContain(bundleOf(buildB))
    for (const e of [first, second]) expect(appFrame(e)).toMatchObject({ function: 'throwTestError', filename: `${site.origin}/src/App.vue` })
    expect(second.issueId).toBe(first.issueId)
    expect((await issueOf(request, first.issueId)).count).toBe(2)

    await page.goto(`${MOCK_SENTRY_UI}/issues`)
    await expect(page.getByTestId('issue-row')).toHaveCount(1)
    await expect(page.getByTestId('issue-row').getByTestId('issue-count')).toHaveText('2')
    await snap(page, '正式建置版：不同 hash 的錯誤合併成一個 Issue')
  })

  test('反面：.map 抓不到（伺服器回 index.html）時保留 bundle 位置', about('提供刪掉 .map 的正式建置版（靜態伺服器像 nginx 一樣對不存在的 .map 回 index.html），送出測試錯誤，確認事件照常存入，frame 保留 assets/index-<hash>.js 的位置與壓縮過的函式名、沒有 generated，並分到與可還原版本不同的 Issue；Stack Trace 顯示 bundle 位置且沒有 title。'), async ({ page, request }) => {
    root = buildA
    const mapped = await nextEvent(page, request, site.origin)
    const unmapped = await nextEvent(page, request, siteNoMaps.origin)
    const top = unmapped.exceptions[0].frames.find((f) => f.filename?.includes('/assets/index-'))!
    expect(top.filename).toBe(`${siteNoMaps.origin}/assets/${bundleOf(buildA)}`)
    expect(top.generated).toBeUndefined()
    expect(top.function).not.toBe('throwTestError')
    expect(unmapped.issueId).not.toBe(mapped.issueId)

    await page.goto(`${MOCK_SENTRY_UI}/issues/${unmapped.issueId}?event=${unmapped.id}`)
    const file = page.locator('.stack__frame--app .stack__file')
    await expect(file).toHaveText(new RegExp(`^/assets/index-.*\\.js:\\d+:\\d+$`))
    await expect(file).not.toHaveAttribute('title')
    await file.scrollIntoViewIfNeeded()
    await snap(page, '正式建置版沒有 .map：顯示 bundle 位置')
  })
})

// =============================================================================================
// 反面：抓不到或不該抓的 source map（shared mock-sentry, default settings）
// =============================================================================================

test.describe('反面：source map 失敗時保留原始 frame', () => {
  const failures: { name: string; setup: (dir: string) => void; untouched?: string }[] = [
    { name: '腳本不存在（404）', setup: () => {} },
    { name: '腳本沒有 source map（沒有註解、<腳本>.map 404）', setup: (dir) => fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n`)) },
    {
      name: '.map 不是 JSON（SPA fallback 回 HTML）',
      setup: (dir) => {
        fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
        fixture.route(`${dir}/assets/min.js.map`, send('<!doctype html><div id="app"></div>', 'text/html'))
      },
    },
    {
      name: '.map 是壞掉的 JSON',
      setup: (dir) => {
        fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
        fixture.route(`${dir}/assets/min.js.map`, send('{"version":3,"sources":["a.ts"],"mappings":', 'application/json'))
      },
    },
    {
      name: 'inline data URL 是壞掉的 base64 JSON',
      setup: (dir) => fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=data:application/json;base64,e3t7bm90IGpzb24=\n`)),
    },
    {
      name: '.map 的結構不合法（mappings 不是字串）',
      setup: (dir) => {
        fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
        fixture.route(`${dir}/assets/min.js.map`, send(JSON.stringify({ version: 3, sources: ['a.ts'], names: [], mappings: 123 }), 'application/json'))
      },
    },
    {
      name: '.map 沒有 sources',
      setup: (dir) => {
        fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
        fixture.route(`${dir}/assets/min.js.map`, send(JSON.stringify({ version: 3, mappings: 'AAAA' }), 'application/json'))
      },
    },
    {
      name: '.map 沒有對應到該位置',
      setup: (dir) => {
        fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
        fixture.route(`${dir}/assets/min.js.map`, send(JSON.stringify({ version: 3, sources: ['a.ts'], names: [], mappings: '' }), 'application/json'))
      },
    },
    {
      name: '腳本轉址（不跟隨）',
      setup: (dir) => {
        fixture.route(`${dir}/assets/min.js`, (_req, res) => res.writeHead(302, { location: `${dir}/real/min.js` }).end())
        fixture.route(`${dir}/real/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
        fixture.route(`${dir}/real/min.js.map`, send(fixtureMap(), 'application/json'))
      },
      untouched: '/real/min.js',
    },
    {
      name: '腳本超過 20MB（Content-Length）',
      setup: (dir) =>
        fixture.route(`${dir}/assets/min.js`, (_req, res) => {
          res.writeHead(200, { 'content-type': 'application/javascript', 'content-length': String(25 * 1024 * 1024) })
          res.write(`${MINIFIED}\n`)
          // never finishes: the server must give up on the declared size alone
        }),
    },
    {
      name: '.map 指向其他 origin（不抓）',
      setup: (dir) => {
        fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=${other.origin}${dir}/min.js.map\n`))
        other.route(`${dir}/min.js.map`, send(fixtureMap(), 'application/json'))
      },
    },
  ]

  for (const { name, setup, untouched } of failures) {
    test(`保留原始 frame：${name}`, about(`fixture 腳本的 source map 出問題（${name}），以 API 送出指向它的錯誤，確認回應 200、事件照常存入、frame 保留瀏覽器回報的檔名／行號／函式名且沒有 generated，伺服器沒有去抓不該抓的網址。`), async ({ request }) => {
      const dir = scope()
      setup(dir)
      const raw = frameAt(`${fixture.origin}${dir}/assets/min.js`)
      const event = errorEvent(`${fixture.origin}${dir}/`, [raw])
      const { ms } = await ingest(request, event)
      expect(ms, '失敗時不會等到逾時').toBeLessThan(2500)
      const detail = await eventDetail(request, event.event_id)
      expect(detail.title).toBe(`TypeError: ${event.exception.values[0].value}`)
      expectUnmapped(detail.exceptions[0].frames[0], raw)
      if (untouched) expect(fixture.hits(`${dir}${untouched}`), `不跟隨轉址：${untouched} 沒被抓`).toBe(0)
      expect(other.hitsUnder(dir), '其他 origin 沒被抓').toBe(0)
    })
  }

  test('保留原始 frame：腳本逾時（3 秒）不拖住接收', about('fixture 腳本收到請求後永遠不回應，以 API 送出指向它的錯誤，確認伺服器約 3 秒後放棄（回應在 6 秒內）、事件照常存入且 frame 保留原值；之後 mock-sentry 仍正常接收其他事件。'), async ({ request }) => {
    const dir = scope()
    fixture.route(`${dir}/assets/min.js`, () => {
      /* never answers */
    })
    const raw = frameAt(`${fixture.origin}${dir}/assets/min.js`)
    const event = errorEvent(`${fixture.origin}${dir}/`, [raw])
    const { ms } = await ingest(request, event)
    expect(fixture.hits(`${dir}/assets/min.js`)).toBe(1)
    expect(ms).toBeGreaterThanOrEqual(2500)
    expect(ms).toBeLessThan(6000)
    expectUnmapped((await eventDetail(request, event.event_id)).exceptions[0].frames[0], raw)

    const next = errorEvent('http://localhost/', [{ filename: 'app:///main.js', function: 'main', lineno: 1, colno: 1 }])
    const { ms: quick } = await ingest(request, next)
    expect(quick).toBeLessThan(2500)
    await eventDetail(request, next.event_id)
  })

  test('保留原始 frame：整個事件超過 4 秒預算', about('fixture 腳本與 .map 各延遲 2.5 秒才回應（每個請求都在 3 秒逾時內，但合計超過每事件 4 秒的預算），確認回應約在 4 秒放棄、事件照常存入且 frame 保留原值。'), async ({ request }) => {
    const dir = scope()
    const slow = (body: string, type: string): Handler => (_req, res) => {
      setTimeout(() => res.writeHead(200, { 'content-type': type }).end(body), 2500)
    }
    fixture.route(`${dir}/assets/min.js`, slow(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`, 'application/javascript'))
    fixture.route(`${dir}/assets/min.js.map`, slow(fixtureMap(), 'application/json'))
    const raw = frameAt(`${fixture.origin}${dir}/assets/min.js`)
    const event = errorEvent(`${fixture.origin}${dir}/`, [raw])
    const { ms } = await ingest(request, event)
    expect(ms).toBeGreaterThanOrEqual(3500)
    expect(ms).toBeLessThan(6000)
    expectUnmapped((await eventDetail(request, event.event_id)).exceptions[0].frames[0], raw)
  })

  test('不抓：腳本與事件頁面不同 origin', about('事件的 request.url 在另一個 origin，frame 指向可正常還原的 fixture 腳本，確認伺服器預設只抓同 origin，fixture server 收到 0 個請求、frame 保留原值。'), async ({ request }) => {
    const dir = scope()
    fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
    fixture.route(`${dir}/assets/min.js.map`, send(fixtureMap(), 'application/json'))
    const raw = frameAt(`${fixture.origin}${dir}/assets/min.js`)
    const event = errorEvent(`${other.origin}/shop/`, [raw])
    await ingest(request, event)
    expectUnmapped((await eventDetail(request, event.event_id)).exceptions[0].frames[0], raw)
    expect(fixture.hitsUnder(dir), '沒有抓任何東西').toBe(0)
    // without a page URL nothing is same-origin either
    const noPage = errorEvent('', [raw])
    delete (noPage as { request?: unknown }).request
    await ingest(request, noPage)
    expectUnmapped((await eventDetail(request, noPage.event_id)).exceptions[0].frames[0], raw)
    expect(fixture.hitsUnder(dir)).toBe(0)
  })

  test('不抓：雲端 metadata 位址與非 http 網址', about('frame 指向 169.254.169.254、metadata.google.internal（事件頁面也在同一個 host）與 app://、file://、webpack://、data: 等非 http 網址，以及缺少行號／欄號的 frame，確認伺服器不嘗試連線（回應很快）、frame 全部保留原值，fixture 沒收到請求。'), async ({ request }) => {
    const dir = scope()
    fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
    fixture.route(`${dir}/assets/min.js.map`, send(fixtureMap(), 'application/json'))
    const cases: { page: string; frames: RawFrame[] }[] = [
      { page: 'http://169.254.169.254/', frames: [frameAt('http://169.254.169.254/latest/meta-data/app.js')] },
      { page: 'http://metadata.google.internal/', frames: [frameAt('http://metadata.google.internal/computeMetadata/v1/app.js')] },
      {
        page: `${fixture.origin}${dir}/`,
        frames: [
          frameAt('app:///main.js'),
          frameAt('file:///etc/hosts'),
          frameAt('webpack://storefront/./src/main.ts'),
          frameAt(`data:application/javascript,${encodeURIComponent(MINIFIED)}`),
          { function: 'noFile', lineno: 3, colno: 4, in_app: true },
          // a script that maps fine, but the frame has no line / column
          { filename: `${fixture.origin}${dir}/assets/min.js`, abs_path: `${fixture.origin}${dir}/assets/min.js`, function: 'a', in_app: true },
          { filename: `${fixture.origin}${dir}/assets/min.js`, abs_path: `${fixture.origin}${dir}/assets/min.js`, function: 'a', lineno: 1, in_app: true },
        ],
      },
    ]
    for (const { page, frames } of cases) {
      const event = errorEvent(page, frames)
      const { ms } = await ingest(request, event)
      expect(ms, `${page}：沒有嘗試連線`).toBeLessThan(1500)
      const stored = (await eventDetail(request, event.event_id)).exceptions[0].frames
      // stored newest first
      frames.forEach((raw, i) => expectUnmapped(stored[frames.length - 1 - i], raw))
    }
    expect(fixture.hitsUnder(dir)).toBe(0)
  })

  test('上限：每個事件最多抓 10 個腳本、還原 100 個 frame', about('送出 12 個不同腳本的 frame，確認只抓最新的 10 個腳本、最舊的 2 個 frame 保留原值；再送出同一腳本的 105 個 frame，確認最新的 100 個還原、最舊的 5 個保留原值。'), async ({ request }) => {
    const dir = scope()
    const urls = Array.from({ length: 12 }, (_, i) => `${fixture.origin}${dir}/assets/s${i}.js`)
    for (const [i] of urls.entries()) {
      fixture.route(`${dir}/assets/s${i}.js`, send(`${MINIFIED}\n//# sourceMappingURL=s${i}.js.map\n`))
      fixture.route(`${dir}/assets/s${i}.js.map`, send(fixtureMap(), 'application/json'))
    }
    const scripts = errorEvent(`${fixture.origin}${dir}/`, urls.map((u) => frameAt(u)))
    await ingest(request, scripts)
    const stored = (await eventDetail(request, scripts.event_id)).exceptions[0].frames // newest (s11) first
    expect(stored.slice(0, 10).every((f) => f.function === 'chargeCard' && f.generated)).toBe(true)
    expect(stored.slice(10).map((f) => f.filename)).toEqual([urls[1], urls[0]])
    expect(stored.slice(10).every((f) => f.generated === undefined)).toBe(true)
    expect(urls.filter((_, i) => fixture.hits(`${dir}/assets/s${i}.js`) > 0)).toHaveLength(10)
    expect(fixture.hits(`${dir}/assets/s0.js`) + fixture.hits(`${dir}/assets/s1.js`)).toBe(0)

    const many = errorEvent(`${fixture.origin}${dir}/`, Array.from({ length: 105 }, () => frameAt(urls[11])))
    await ingest(request, many)
    const frames = (await eventDetail(request, many.event_id)).exceptions[0].frames
    expect(frames).toHaveLength(105)
    expect(frames.filter((f) => f.generated)).toHaveLength(100)
    expect(frames.slice(100).every((f) => f.generated === undefined && f.function === 'a')).toBe(true)
  })

  test('畫面：沒還原的 frame 顯示原位置、沒有建置後位置的 title', about('送出指向沒有 source map 的 fixture 腳本的錯誤，開 Issue 詳情，確認 culprit 與 Stack Trace 顯示瀏覽器回報的 assets/min.js:1:14 與函式名 a，檔名沒有 title。'), async ({ page, request }) => {
    const dir = scope()
    fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n`))
    const event = errorEvent(`${fixture.origin}${dir}/`, [frameAt(`${fixture.origin}${dir}/assets/min.js`)])
    await ingest(request, event)
    const { issueId } = await eventDetail(request, event.event_id)
    await page.goto(`${MOCK_SENTRY_UI}/issues/${issueId}?event=${event.event_id}`)
    await expect(page.locator('.issue-head__culprit')).toHaveText(`a · ${dir.slice(1)}/assets/min.js:1`)
    const frame = page.locator('.stack__frame--app')
    await expect(frame.locator('code')).toHaveText('a')
    await expect(frame.locator('.stack__file')).toHaveText(`${dir}/assets/min.js:1:14`)
    await expect(frame.locator('.stack__file')).not.toHaveAttribute('title')
    await snap(page, '沒有 source map：Stack Trace 顯示原位置')
  })
})

// =============================================================================================
// 反面：不合法的資料、分組
// =============================================================================================

test.describe('反面：不合法的資料與分組', () => {
  test('不合法的 envelope 與 store 回 400，伺服器照常運作', about('對 /api/1/envelope 送出非 JSON 標頭、壞掉的 item 標頭，對 /api/1/store 送出非 JSON，確認都回 400 且沒有存入事件；之後 /api/health 正常、合法的 envelope 照常存入。'), async ({ request }) => {
    const post = (path: string, data: string) => request.post(`${MOCK_SENTRY_API}/api/1/${path}`, { data, headers: { 'content-type': 'text/plain' } })
    const bad = [
      ['envelope', 'this is not an envelope\n'],
      ['envelope', `{"event_id":"${hex(32)}"}\n{type: event}\n{}\n`],
      ['store', '{"message": '],
    ] as const
    for (const [path, body] of bad) {
      const res = await post(path, body)
      expect(res.status(), `${path} ← ${JSON.stringify(body)}`).toBe(400)
      expect((await res.json()).error).toMatch(/^Invalid (envelope|event)/)
    }
    expect(await (await request.get(`${MOCK_SENTRY_API}/api/events`)).json()).toEqual([])
    expect((await request.get(`${MOCK_SENTRY_API}/api/health`)).ok()).toBe(true)

    const event = errorEvent('http://localhost/', [{ filename: 'app:///main.js', function: 'main', lineno: 1, colno: 1 }])
    await ingest(request, event)
    expect((await eventDetail(request, event.event_id)).title).toBe(`TypeError: ${event.exception.values[0].value}`)
  })

  test('store 收到不是物件的 JSON（null、數字、字串、陣列）回 400，伺服器照常運作', about('對 /api/1/store 送出合法 JSON 但不是事件物件的 null、123、\"x\" 與 []，確認回 400（與其他不合法內容一致）而不是 500，沒有存入事件，之後合法的事件照常存入。'), async ({ request }) => {
    for (const body of ['null', '123', '"x"', '[]']) {
      const res = await request.post(`${MOCK_SENTRY_API}/api/1/store`, { data: body, headers: { 'content-type': 'text/plain' } })
      expect(res.status(), `store ← ${body}`).toBe(400)
    }
    expect(await (await request.get(`${MOCK_SENTRY_API}/api/events`)).json()).toEqual([])
    const event = errorEvent('http://localhost/', [{ filename: 'app:///main.js', function: 'main', lineno: 1, colno: 1 }])
    await ingest(request, event)
    await eventDetail(request, event.event_id)
  })

  test('envelope 裡不是物件的 item 被略過，同一個 envelope 的合法 item 照收', about('送出一個 envelope：event、log、span、transaction、replay_event 的內容是 null、數字、字串或陣列，後面再接一個指向可還原 fixture 腳本的合法 event，確認回 200、只存入那一筆合法事件（frame 照常還原成 chargeCard）、沒有多出日誌／replay／Web Vitals；envelope 標頭或 item 標頭不是物件時回 400 且不存任何東西，之後伺服器照常接收。'), async ({ request }) => {
    const dir = scope()
    fixture.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
    fixture.route(`${dir}/assets/min.js.map`, send(fixtureMap(), 'application/json'))
    const valid = errorEvent(`${fixture.origin}${dir}/`, [frameAt(`${fixture.origin}${dir}/assets/min.js`)])
    const post = (body: string) =>
      request.post(`${MOCK_SENTRY_API}/api/1/envelope`, { data: body, headers: { 'content-type': 'text/plain' } })
    const stats = async () => (await request.get(`${MOCK_SENTRY_API}/api/stats`)).json()
    const before = await stats()

    const junk = ['null', '123', '"x"', '[1,2]']
    const lines = [JSON.stringify({ event_id: valid.event_id })]
    for (const [i, type] of ['event', 'log', 'span', 'transaction', 'replay_event'].entries()) lines.push(JSON.stringify({ type }), junk[i % junk.length])
    lines.push(JSON.stringify({ type: 'event' }), JSON.stringify(valid))
    const res = await post(lines.join('\n') + '\n')
    expect(res.status()).toBe(200)
    expect((await res.json()).id).toBe(valid.event_id)

    const events: { id: string }[] = await (await request.get(`${MOCK_SENTRY_API}/api/events`)).json()
    expect(events.map((e) => e.id)).toEqual([valid.event_id])
    expect((await eventDetail(request, valid.event_id)).exceptions[0].frames[0]).toMatchObject({ function: 'chargeCard', lineno: ORIGINAL_LINE })
    const after = await stats()
    for (const key of ['logCount', 'replayCount', 'vitalSampleCount']) expect(after[key], key).toBe(before[key])

    for (const body of ['[]\n{"type":"event"}\n{}\n', 'null\n', `{}\nnull\n${JSON.stringify(valid)}\n`, `{}\n["event"]\n${JSON.stringify(valid)}\n`]) {
      const bad = await post(body)
      expect(bad.status(), JSON.stringify(body)).toBe(400)
      expect((await bad.json()).error).toMatch(/^Invalid envelope: (envelope|item) header is not an object$/)
    }
    expect((await (await request.get(`${MOCK_SENTRY_API}/api/events`)).json()).length).toBe(1)
    const next = errorEvent('http://localhost/', [{ filename: 'app:///main.js', function: 'main', lineno: 1, colno: 1 }])
    await ingest(request, next)
    await eventDetail(request, next.event_id)
  })

  test('自訂 fingerprint 的分組不受 source map 影響', about('送出 fingerprint 相同、但 frame 一個可還原（fixture 腳本）一個不可還原的兩個錯誤，確認兩者合併成同一個 Issue；fingerprint 含 {{ default }} 的錯誤則照預設規則以還原後的位置分組（換回同一個原始函式的兩個不同腳本合併，與未還原的分開）。'), async ({ request }) => {
    const dir = scope()
    for (const name of ['v1', 'v2']) {
      fixture.route(`${dir}/${name}/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
      fixture.route(`${dir}/${name}/min.js.map`, send(fixtureMap(['../src/payment.ts']), 'application/json'))
    }
    const page = `${fixture.origin}${dir}/`
    const custom = [
      errorEvent(page, [frameAt(`${fixture.origin}${dir}/v1/min.js`)], { fingerprint: ['payment-flow'] }),
      errorEvent(page, [frameAt('app:///other.js', 9, 9, 'other')], { fingerprint: ['payment-flow'] }),
    ]
    const defaults = [
      errorEvent(page, [frameAt(`${fixture.origin}${dir}/v1/min.js`)], { fingerprint: ['{{ default }}'] }),
      errorEvent(page, [frameAt(`${fixture.origin}${dir}/v2/min.js`)], { fingerprint: ['{{ default }}'] }),
      errorEvent(page, [frameAt(`${fixture.origin}${dir}/missing/min.js`)], { fingerprint: ['{{ default }}'] }),
    ]
    for (const e of [...custom, ...defaults]) await ingest(request, e)
    const ids = await Promise.all([...custom, ...defaults].map(async (e) => (await eventDetail(request, e.event_id)).issueId))
    expect(ids[1], '自訂 fingerprint 合併').toBe(ids[0])
    expect(ids[3], '還原到同一個函式的不同腳本合併').toBe(ids[2])
    expect(ids[2]).not.toBe(ids[0])
    expect(ids[4], '還原不了的分開').not.toBe(ids[2])
    expect((await issueOf(request, ids[0])).count).toBe(2)
    expect((await issueOf(request, ids[2])).count).toBe(2)
  })
})

// =============================================================================================
// 設定：MOCK_SENTRY_SOURCEMAPS=0 與 MOCK_SENTRY_SOURCEMAP_ORIGINS（另起 mock-sentry 實例）
// =============================================================================================

test.describe('設定：另起的 mock-sentry 實例', () => {
  test.describe.configure({ mode: 'serial' })

  function routeGoodScript(dir: string, target = fixture) {
    target.route(`${dir}/assets/min.js`, send(`${MINIFIED}\n//# sourceMappingURL=min.js.map\n`))
    target.route(`${dir}/assets/min.js.map`, send(fixtureMap(), 'application/json'))
    return `${target.origin}${dir}/assets/min.js`
  }

  test('MOCK_SENTRY_SOURCEMAPS=0 完全不抓 source map', about('以 MOCK_SENTRY_SOURCEMAPS=0 另起一個 mock-sentry（隨機埠，只存記憶體），送出指向可還原 fixture 腳本的錯誤，確認 fixture 收到 0 個請求、frame 保留原值；同一事件送到預設設定的 mock-sentry 則會還原（對照組）。'), async ({ request }) => {
    test.setTimeout(60_000)
    const off = await startMockSentry({ MOCK_SENTRY_SOURCEMAPS: '0' })
    try {
      const dir = scope()
      const raw = frameAt(routeGoodScript(dir))
      const event = errorEvent(`${fixture.origin}${dir}/`, [raw])
      await ingest(request, event, off.base)
      expectUnmapped((await eventDetail(request, event.event_id, off.base)).exceptions[0].frames[0], raw)
      expect(fixture.hitsUnder(dir), '關閉時不抓').toBe(0)

      await ingest(request, event)
      expect((await eventDetail(request, event.event_id)).exceptions[0].frames[0].function).toBe('chargeCard')
      expect(fixture.hitsUnder(dir)).toBeGreaterThan(0)
    } finally {
      await off.stop()
    }
  })

  test('MOCK_SENTRY_SOURCEMAP_ORIGINS 只抓清單內的 origin', about('以 MOCK_SENTRY_SOURCEMAP_ORIGINS=<fixture origin> 另起 mock-sentry，確認頁面在別的網域時仍會還原清單內 origin 的腳本，而清單外的 origin 即使與事件頁面同 origin 也不抓（請求數 0）；設成 * 時任何 http(s) 都會抓，但 metadata 位址與非 http 網址仍不抓。'), async ({ request }) => {
    test.setTimeout(60_000)
    const listed = await startMockSentry({ MOCK_SENTRY_SOURCEMAP_ORIGINS: `${fixture.origin}, https://demo.example.com` })
    try {
      const dir = scope()
      const event = errorEvent('https://demo.example.com/huarongdao/', [frameAt(routeGoodScript(dir))])
      await ingest(request, event, listed.base)
      expect((await eventDetail(request, event.event_id, listed.base)).exceptions[0].frames[0]).toMatchObject({ function: 'chargeCard', lineno: ORIGINAL_LINE })

      const otherDir = scope()
      const raw = frameAt(routeGoodScript(otherDir, other))
      const sameOrigin = errorEvent(`${other.origin}${otherDir}/`, [raw])
      await ingest(request, sameOrigin, listed.base)
      expectUnmapped((await eventDetail(request, sameOrigin.event_id, listed.base)).exceptions[0].frames[0], raw)
      expect(other.hitsUnder(otherDir), '清單外的 origin 不抓').toBe(0)
    } finally {
      await listed.stop()
    }

    const any = await startMockSentry({ MOCK_SENTRY_SOURCEMAP_ORIGINS: '*' })
    try {
      const dir = scope()
      const event = errorEvent('https://elsewhere.example.com/', [frameAt(routeGoodScript(dir, other))])
      await ingest(request, event, any.base)
      expect((await eventDetail(request, event.event_id, any.base)).exceptions[0].frames[0].function).toBe('chargeCard')

      const blocked = [frameAt('http://169.254.169.254/latest/meta-data/app.js'), frameAt('file:///etc/hosts')]
      const unsafe = errorEvent('https://elsewhere.example.com/', blocked)
      const { ms } = await ingest(request, unsafe, any.base)
      expect(ms).toBeLessThan(1500)
      const stored = (await eventDetail(request, unsafe.event_id, any.base)).exceptions[0].frames
      expectUnmapped(stored[0], blocked[1])
      expectUnmapped(stored[1], blocked[0])
    } finally {
      await any.stop()
    }
  })
})
