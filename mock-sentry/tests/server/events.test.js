import { describe, expect, test } from 'vitest'
import { culpritOf, isLibraryFile, normalizeText, summarizeEvent, toStoredEvent, userKeyOf } from '../../server/events.js'
import { errorEvent, frame } from '../helpers.js'

const DEV = 'http://localhost:5174'
const vueFrame = (fn, line) => ({
  filename: `${DEV}/node_modules/.vite/deps/vue.js?v=abc`,
  function: fn,
  in_app: true,
  lineno: line,
  colno: 1,
})

/** What sourcemaps.js produces for the dev frame: same file URL, original line. */
const mapped = (raw, line = 87) =>
  raw.exception.values.map((e) => ({
    ...e,
    stacktrace: {
      frames: e.stacktrace.frames.map((f) =>
        f.filename.endsWith('/src/App.vue')
          ? { ...f, lineno: line, colno: 9, generated: { filename: f.filename, lineno: f.lineno, colno: f.colno } }
          : f,
      ),
    },
  }))

describe('toStoredEvent', () => {
  const raw = errorEvent([vueFrame('callWithErrorHandling', 1995), frame(`${DEV}/src/App.vue`, { lineno: 117, colno: 10 })])

  test('frames 最新的在前，帶出換算後的行號與 generated', () => {
    const stored = toStoredEvent('1', raw, mapped(raw))
    expect(stored.exceptions[0].frames[0]).toEqual({
      function: 'throwTestError',
      filename: `${DEV}/src/App.vue`,
      lineno: 87,
      colno: 9,
      inApp: true,
      generated: { filename: `${DEV}/src/App.vue`, lineno: 117, colno: 10 },
    })
    expect(stored.exceptions[0].frames[1]).not.toHaveProperty('generated')
    expect(stored.raw).toBe(raw)
  })

  test('沒傳換算結果時用 raw 的 frames', () => {
    expect(toStoredEvent('1', raw).exceptions[0].frames[0].lineno).toBe(117)
  })

  test('Vite dev 下 source map 不改變 issueId（分組只看檔案與函式）', () => {
    const before = toStoredEvent('1', raw).issueId
    expect(toStoredEvent('1', raw, mapped(raw)).issueId).toBe(before)
    // editing the file moves the line: still the same issue
    expect(toStoredEvent('1', raw, mapped(raw, 90)).issueId).toBe(before)
  })

  test('正式建置：不同 bundle hash 換算回同一個原始檔就是同一個 issue', () => {
    const bundle = (hash) => errorEvent([frame(`https://demo/huarongdao/assets/index-${hash}.js`, { function: 'm', lineno: 9, colno: 8651 })])
    const toSource = (r) => [{ ...r.exception.values[0], stacktrace: { frames: [{ ...r.exception.values[0].stacktrace.frames[0], filename: 'https://demo/src/App.vue', lineno: 87 }] } }]
    const a = bundle('aaa')
    const b = bundle('bbb')
    expect(toStoredEvent('1', a).issueId).not.toBe(toStoredEvent('1', b).issueId)
    expect(toStoredEvent('1', a, toSource(a)).issueId).toBe(toStoredEvent('1', b, toSource(b)).issueId)
  })

  test('issueId：自訂 fingerprint、訊息裡的數字、專案都會影響分組', () => {
    const msg = (text, extra) => toStoredEvent('1', { message: text, ...extra }).issueId
    expect(msg('第 1 步')).toBe(msg('第 22 步'))
    expect(msg('a', { fingerprint: ['x'] })).toBe(msg('b', { fingerprint: ['x'] }))
    expect(msg('a', { fingerprint: ['{{ default }}'] })).toBe(msg('a'))
    expect(toStoredEvent('1', raw).issueId).not.toBe(toStoredEvent('2', raw).issueId)
    // the step count in the exception value doesn't split an issue
    const other = errorEvent(raw.exception.values[0].stacktrace.frames)
    other.exception.values[0].value = '華容道測試錯誤（第 9 步）'
    expect(toStoredEvent('1', other).issueId).toBe(toStoredEvent('1', raw).issueId)
  })

  test('標題、replayId、時間與 summarizeEvent', () => {
    const stored = toStoredEvent('1', { ...raw, tags: { replayId: 'r1' }, breadcrumbs: { values: [{ timestamp: 1, message: 'm' }] } })
    expect(stored.title).toBe('Error: 華容道測試錯誤（第 3 步）')
    expect(stored.replayId).toBe('r1')
    expect(stored.breadcrumbs[0]).toMatchObject({ timestamp: '1970-01-01T00:00:01.000Z', type: 'default', level: 'info', message: 'm' })
    const summary = summarizeEvent(stored)
    expect(summary).not.toHaveProperty('raw')
    expect(summary.breadcrumbCount).toBe(1)
    expect(toStoredEvent('1', { message: { formatted: 'fmt' } }).title).toBe('fmt')
  })
})

describe('culpritOf', () => {
  test('最上層的專案 frame（略過函式庫），顯示換算後的 App.vue:87', () => {
    const raw = errorEvent([frame(`${DEV}/src/App.vue`, { lineno: 117 }), vueFrame('callWithErrorHandling', 1995)])
    const stored = toStoredEvent('1', raw, [
      { ...raw.exception.values[0], stacktrace: { frames: [{ ...raw.exception.values[0].stacktrace.frames[0], lineno: 87 }, raw.exception.values[0].stacktrace.frames[1]] } },
    ])
    expect(culpritOf(stored)).toBe('throwTestError · src/App.vue:87')
  })

  test('全部是函式庫時退回最新的 frame；沒有 frame 時為 null', () => {
    const stored = toStoredEvent('1', errorEvent([vueFrame('invoker', 8242)]))
    expect(culpritOf(stored)).toBe('invoker · node_modules/.vite/deps/vue.js:8242')
    expect(culpritOf(toStoredEvent('1', { message: 'x' }))).toBeNull()
  })
})

describe('小工具', () => {
  test('normalizeText、isLibraryFile、userKeyOf', () => {
    expect(normalizeText('第 12 步，共 3 次')).toBe('第 <n> 步，共 <n> 次')
    expect(isLibraryFile('/node_modules/@vue/x.js')).toBe(true)
    expect(isLibraryFile('/node_modules/.vite/deps/vue.js')).toBe(true)
    expect(isLibraryFile('/src/App.vue')).toBe(false)
    expect(isLibraryFile(null)).toBe(false)
    expect(userKeyOf({ raw: { user: { id: 'u1' } }, replayId: 'r' })).toBe('u1')
    expect(userKeyOf({ raw: {}, replayId: 'r' })).toBe('r')
    expect(userKeyOf({ raw: {}, replayId: null })).toBeNull()
  })
})
