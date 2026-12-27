import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { clearSourceMapCache, isAllowed, sourceMapOptions, symbolicateExceptions } from '../../server/sourcemaps.js'
import { errorEvent, frame, GENERATED, inlineComment, sampleMap, serve, text } from '../helpers.js'

/** The original App.vue around the throw: line 87 is inside throwTestError. */
const APP_VUE = [...Array(84).fill('// …'), 'function throwTestError() {', '  // comment', '  throw new Error(`x`)', '}'].join('\n')

let host
let other
beforeAll(async () => {
  other = await serve({
    '/app.js': text(GENERATED + inlineComment(sampleMap('Other.vue'))),
    '/cross.js.map': text(sampleMap('Cross.vue'), 'application/json'),
  })
  host = await serve({
    // Vite dev: the transformed module carries an inline map whose source is relative to it
    '/src/App.vue': text(GENERATED + inlineComment(sampleMap('App.vue'))),
    // vite build: a bundle pointing at a .map next to it, sources relative to the map
    '/assets/index-abc.js': text(GENERATED + '//# sourceMappingURL=index-abc.js.map\n'),
    '/assets/index-abc.js.map': text(sampleMap('../src/App.vue', APP_VUE), 'application/json'),
    // build.sourcemap 'hidden': no comment, but <script>.map exists
    '/assets/hidden.js': text(GENERATED),
    '/assets/hidden.js.map': text(sampleMap('../src/Hidden.vue'), 'application/json'),
    // no comment and no .map: the .map request falls through to the SPA's index.html
    '/assets/nomap.js': text(GENERATED),
    // no comment and the .map is a 404
    '/assets/nomap404.js': text(GENERATED),
    '/assets/nomap404.js.map': (_req, res) => res.writeHead(404).end(),
    // map announced only through the SourceMap header
    '/assets/header.js': text(GENERATED, 'application/javascript', { SourceMap: '/maps/header.map' }),
    '/maps/header.map': text(sampleMap('../src/Header.vue'), 'application/json'),
    '/assets/broken.js': text(GENERATED + '//# sourceMappingURL=broken.js.map\n'),
    '/assets/broken.js.map': text('{ not json', 'application/json'),
    '/assets/index-map.js': text(GENERATED + '//# sourceMappingURL=index-map.js.map\n'),
    '/assets/index-map.js.map': text(JSON.stringify({ version: 3, sections: [] }), 'application/json'),
    '/assets/missing.js': (_req, res) => res.writeHead(404).end(),
    '/assets/redirect.js': (_req, res) => res.writeHead(302, { Location: '/src/App.vue' }).end(),
    '/assets/big.js': text(GENERATED + inlineComment(sampleMap('Big.vue')) + '/*' + 'x'.repeat(5000) + '*/'),
    '/assets/slow.js': (_req, res) => {
      setTimeout(() => res.writeHead(200).end(GENERATED + inlineComment(sampleMap('Slow.vue'))), 1000)
    },
    // the map is on another origin than the page
    '/assets/cross.js': text(GENERATED + `//# sourceMappingURL=${other.base}/cross.js.map\n`),
    '/src/Counted.vue': text(GENERATED + inlineComment(sampleMap('Counted.vue'))),
    '/assets/flaky.js': (() => {
      let calls = 0
      return (_req, res) => (++calls === 1 ? res.writeHead(500).end() : text(GENERATED + inlineComment(sampleMap('Flaky.vue')))(_req, res))
    })(),
  })
})
afterAll(async () => {
  await host.close()
  await other.close()
})
afterEach(() => {
  clearSourceMapCache()
  for (const hits of [host.hits, other.hits]) for (const k of Object.keys(hits)) delete hits[k]
  Object.assign(sourceMapOptions, { enabled: true, origins: null, timeoutMs: 3000, budgetMs: 4000, ttlMs: 60_000, failureTtlMs: 5_000, maxBytes: 20 * 1024 * 1024, maxFrames: 100, maxScripts: 10 })
  vi.restoreAllMocks()
})

/** An event sent from `host`'s page (sources are only fetched from the page's origin by default). */
const fromPage = (frames, extra) => errorEvent(frames, { request: { url: `${host.base}/` }, ...extra })
async function mapOne(f, extra) {
  const values = await symbolicateExceptions(fromPage([f], extra))
  return values[0].stacktrace.frames[0]
}
const quiet = () => vi.spyOn(console, 'warn').mockImplementation(() => {})

describe('還原成功', () => {
  test('Vite dev 的 inline data URL：換回 App.vue 第 87 行，保留瀏覽器回報的位置', async () => {
    const url = `${host.base}/src/App.vue`
    const mapped = await mapOne(frame(url))
    expect(mapped).toEqual({
      filename: url,
      abs_path: url,
      function: 'throwTestError',
      in_app: true,
      lineno: 87,
      colno: 3,
      generated: { filename: url, lineno: 3, colno: 5, function: 'throwTestError' },
    })
  })

  test('HMR 的 ?t= 查詢字串：還原後的檔名不帶查詢字串', async () => {
    const mapped = await mapOne(frame(`${host.base}/src/App.vue?t=1700000000`))
    expect(mapped.filename).toBe(`${host.base}/src/App.vue`)
    expect(mapped.lineno).toBe(87)
  })

  test('vite build 的外部 .map：sources 相對於 map 檔解析，壓縮後的函式名從原始碼還原', async () => {
    const url = `${host.base}/assets/index-abc.js`
    const mapped = await mapOne(frame(url, { function: 'm' }))
    expect(mapped).toMatchObject({ filename: `${host.base}/src/App.vue`, lineno: 87, colno: 3, function: 'throwTestError' })
    expect(mapped.generated).toEqual({ filename: url, lineno: 3, colno: 5, function: 'm' })
  })

  test('看起來不是壓縮過的函式名不改', async () => {
    const mapped = await mapOne(frame(`${host.base}/assets/index-abc.js`, { function: 'HTMLButtonElement.invoker' }))
    expect(mapped.function).toBe('HTMLButtonElement.invoker')
    expect((await mapOne(frame(`${host.base}/assets/index-abc.js`, { function: 'Object.m' }))).function).toBe('throwTestError')
  })

  test('map 沒有 sourcesContent 時保留原函式名', async () => {
    expect((await mapOne(frame(`${host.base}/src/App.vue`, { function: 'm' }))).function).toBe('m')
  })

  test('沒有 sourceMappingURL 時改試 <腳本>.map', async () => {
    expect(await mapOne(frame(`${host.base}/assets/hidden.js`))).toMatchObject({ filename: `${host.base}/src/Hidden.vue`, lineno: 87 })
  })

  test('SourceMap 標頭指定的 map', async () => {
    expect(await mapOne(frame(`${host.base}/assets/header.js`))).toMatchObject({ filename: `${host.base}/src/Header.vue`, lineno: 87 })
  })
})

describe('失敗時保留原值', () => {
  const unchanged = async (f, extra) => expect(await mapOne(f, extra)).toEqual(f)

  test('腳本 404', () => unchanged(frame(`${host.base}/assets/missing.js`)))
  test('沒有 sourceMappingURL 且 .map 404', () => unchanged(frame(`${host.base}/assets/nomap404.js`)))
  test('沒有 sourceMappingURL 且 .map 被 SPA fallback 回 index.html', () => unchanged(frame(`${host.base}/assets/nomap.js`)))
  test('map 不是合法 JSON', () => {
    quiet()
    return unchanged(frame(`${host.base}/assets/broken.js`))
  })
  test('index map（sections）', () => unchanged(frame(`${host.base}/assets/index-map.js`)))
  test('轉址不跟隨', () => {
    quiet()
    return unchanged(frame(`${host.base}/assets/redirect.js`))
  })
  test('超過大小上限', () => {
    quiet()
    sourceMapOptions.maxBytes = 1000
    return unchanged(frame(`${host.base}/assets/big.js`))
  })
  test('連線被拒', async () => {
    quiet()
    sourceMapOptions.origins = ['*']
    await unchanged(frame('http://127.0.0.1:9/app.js'))
  })
  test('單一請求逾時', async () => {
    quiet()
    sourceMapOptions.timeoutMs = 100
    const started = Date.now()
    await unchanged(frame(`${host.base}/assets/slow.js`))
    expect(Date.now() - started).toBeLessThan(900)
  })
  test('整筆事件超過時間預算時全部用原值', async () => {
    quiet()
    sourceMapOptions.budgetMs = 100
    const frames = [frame(`${host.base}/src/App.vue`), frame(`${host.base}/assets/slow.js`)]
    const started = Date.now()
    expect(await symbolicateExceptions(fromPage(frames))).toBeNull()
    expect(Date.now() - started).toBeLessThan(900)
  })
  test('對應不到的位置', () => unchanged(frame(`${host.base}/src/App.vue`, { lineno: 1, colno: 1 })))
  test('非 http(s) 網址：app:///、webpack://、相對路徑', async () => {
    for (const url of ['app:///main.js', 'webpack://app/./src/App.vue', '/src/App.vue', 'src/App.vue']) await unchanged(frame(url))
    expect(host.hits['/src/App.vue']).toBeUndefined()
  })
  test('缺 lineno 或 colno', async () => {
    await unchanged(frame(`${host.base}/src/App.vue`, { lineno: null }))
    await unchanged(frame(`${host.base}/src/App.vue`, { colno: undefined }))
    expect(host.hits['/src/App.vue']).toBeUndefined()
  })
})

describe('允許抓取的網址（SSRF 防護）', () => {
  test('預設只抓和事件頁面同 origin 的腳本', async () => {
    const f = frame(`${other.base}/app.js`)
    expect(await mapOne(f)).toEqual(f)
    expect(other.hits['/app.js']).toBeUndefined()
    // no page URL at all: nothing is fetched
    const values = await symbolicateExceptions(errorEvent([frame(`${host.base}/src/App.vue`)]))
    expect(values[0].stacktrace.frames[0].lineno).toBe(3)
    expect(host.hits['/src/App.vue']).toBeUndefined()
  })

  test('MOCK_SENTRY_SOURCEMAP_ORIGINS 的允許清單取代同 origin 規則', async () => {
    sourceMapOptions.origins = [other.base]
    expect((await mapOne(frame(`${other.base}/app.js`))).lineno).toBe(87)
    const own = frame(`${host.base}/src/App.vue`)
    expect(await mapOne(own)).toEqual(own)
  })

  test('雲端 metadata 主機即使允許全部也不抓', () => {
    sourceMapOptions.origins = ['*']
    expect(isAllowed('http://169.254.169.254/latest/meta-data', 'http://169.254.169.254/')).toBe(false)
    expect(isAllowed('http://metadata.google.internal/x.js', 'http://metadata.google.internal/')).toBe(false)
    expect(isAllowed('https://example.com/a.js', null)).toBe(true)
  })

  test('map 網址也要符合規則', async () => {
    // the script is same-origin but its sourceMappingURL points at another origin
    const f = frame(`${host.base}/assets/cross.js`)
    expect(await mapOne(f)).toEqual(f)
    expect(host.hits['/assets/cross.js']).toBe(1)
    expect(other.hits['/cross.js.map']).toBeUndefined()
  })

  test('每筆事件最多處理 maxFrames 個 frame（從最新的開始）與 maxScripts 個腳本', async () => {
    sourceMapOptions.maxFrames = 1
    const url = `${host.base}/src/App.vue`
    const [older, newer] = (await symbolicateExceptions(fromPage([frame(url), frame(url)])))[0].stacktrace.frames
    expect(newer.lineno).toBe(87)
    expect(older.lineno).toBe(3)

    clearSourceMapCache()
    Object.assign(sourceMapOptions, { maxFrames: 100, maxScripts: 1 })
    const frames = [frame(`${host.base}/assets/hidden.js`), frame(url)]
    const mapped = (await symbolicateExceptions(fromPage(frames)))[0].stacktrace.frames
    expect(mapped.map((f) => f.lineno)).toEqual([3, 87])
    expect(host.hits['/assets/hidden.js']).toBeUndefined()
  })
})

describe('快取', () => {
  test('同一個腳本只抓一次（含同時進行的請求），過期後重抓', async () => {
    const url = `${host.base}/src/Counted.vue`
    await Promise.all([mapOne(frame(url)), mapOne(frame(url)), symbolicateExceptions(fromPage([frame(url), frame(url)]))])
    await mapOne(frame(url))
    expect(host.hits['/src/Counted.vue']).toBe(1)

    sourceMapOptions.ttlMs = 0
    await mapOne(frame(url))
    expect(host.hits['/src/Counted.vue']).toBe(2)
  })

  test('失敗的結果只快取 failureTtlMs，之後重試', async () => {
    const url = `${host.base}/assets/flaky.js`
    expect((await mapOne(frame(url))).lineno).toBe(3)
    expect((await mapOne(frame(url))).lineno).toBe(3) // still the cached failure
    expect(host.hits['/assets/flaky.js']).toBe(1)
    sourceMapOptions.failureTtlMs = 0
    expect((await mapOne(frame(url))).lineno).toBe(87)
    expect(host.hits['/assets/flaky.js']).toBe(2)
  })
})

describe('其他', () => {
  test('不修改傳入的 raw 事件', async () => {
    const raw = fromPage([frame(`${host.base}/src/App.vue`)])
    const before = structuredClone(raw)
    await symbolicateExceptions(raw)
    expect(raw).toEqual(before)
  })

  test('沒有 stack trace 或關閉功能（MOCK_SENTRY_SOURCEMAPS=0）時回傳 null', async () => {
    expect(await symbolicateExceptions({ message: 'hi' })).toBeNull()
    expect(await symbolicateExceptions(fromPage([]))).toBeNull()
    sourceMapOptions.enabled = false
    expect(await symbolicateExceptions(fromPage([frame(`${host.base}/src/App.vue`)]))).toBeNull()
    expect(host.hits['/src/App.vue']).toBeUndefined()
  })
})
