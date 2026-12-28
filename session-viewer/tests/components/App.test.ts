// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import App from '../../src/App.vue'
import { SAMPLE } from '../../src/data/sample'
import { THEME_KEY } from '../../src/lib/theme'
import { view } from '../../src/state'

let w: VueWrapper | null = null
async function open(search: string) {
  history.replaceState(null, '', `/${search}`)
  w = mount(App, { attachTo: document.body })
  await flushPromises()
  await nextTick()
  return w
}
const settle = async () => {
  for (let i = 0; i < 4; i++) await nextTick()
}

beforeEach(() => {
  Object.assign(view, { query: '', mode: 'all', showTools: true, showSystem: false })
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})
afterEach(() => {
  w?.unmount()
  w = null
  vi.restoreAllMocks()
})

describe('App：載入', () => {
  test('沒有參數時顯示載入畫面', async () => {
    const app = await open('')
    expect(app.find('[data-load-screen]').exists()).toBe(true)
    expect(app.text()).toContain('選擇 session.json')
  })
  test('「看範例」顯示範例 session', async () => {
    const app = await open('')
    await app.get('[data-sample]').trigger('click')
    await settle()
    expect(app.get('h1.title').text()).toBe(SAMPLE.title)
  })
  test('選到格式錯誤的檔案顯示錯誤、不丟例外', async () => {
    const app = await open('')
    const input = app.get('[data-file-input]')
    const file = new File(['{not json'], 'bad.json', { type: 'application/json' })
    Object.defineProperty(input.element, 'files', { value: [file] })
    await input.trigger('change')
    await flushPromises()
    await settle()
    expect(app.get('[data-load-error]').text()).toContain('不是有效的 JSON')
  })
  test('src 指向其他網站時拒絕、不發請求', async () => {
    const spy = vi.spyOn(globalThis, 'fetch')
    const app = await open('?src=https://evil.example/s.json')
    expect(spy).not.toHaveBeenCalled()
    expect(app.get('[data-load-error]').text()).toContain('同一個網站')
  })
  test('src 讀取同網站的 session.json', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ...SAMPLE, prev: undefined, next: { id: 'x', title: '下一段', src: '../b/session.json' } })))
    const app = await open('?src=/sessions/a/session.json')
    await settle()
    expect(app.get('h1.title').text()).toBe(SAMPLE.title)
    expect(app.find('[data-session-link="prev"]').exists()).toBe(false)
    expect(app.get('.chain [data-session-link="next"]').attributes('href')).toBe('?src=%2Fsessions%2Fb%2Fsession.json')
  })
  test('src 檔案不存在（404）顯示找不到檔案與路徑', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Not Found', { status: 404 }))
    const app = await open('?src=/sessions/missing/session.json')
    await settle()
    const err = app.get('[data-load-error]')
    expect(err.text()).toContain('找不到檔案：/sessions/missing/session.json')
    expect(err.text()).not.toContain('JSON')
    expect(app.find('[data-load-screen]').exists()).toBe(true)
  })
  test('src 檔案不存在但伺服器回 200 + index.html（SPA fallback）也顯示找不到檔案', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('<!doctype html><html><head><title>Session 紀錄檢視器</title></head><body><div id="app"></div></body></html>', { headers: { 'content-type': 'text/html' } }),
    )
    const app = await open('?src=missing.json')
    await settle()
    expect(app.get('[data-load-error]').text()).toContain('找不到檔案：missing.json')
    expect(app.get('[data-load-error]').text()).not.toContain('不是有效的 JSON')
  })
  test('src 路徑含 HTML 字元時以文字顯示、不被當成標籤', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 404 }))
    const app = await open(`?src=${encodeURIComponent('/x/<b>y</b>.json')}`)
    await settle()
    const err = app.get('[data-load-error]')
    expect(err.text()).toContain('找不到檔案：/x/<b>y</b>.json')
    expect(err.findAll('p b')).toHaveLength(1) // 只有「無法開啟這份紀錄」的 <b>
  })
  test('src 的內容是壞掉的 JSON 時顯示不是有效的 JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{not json', { headers: { 'content-type': 'application/json' } }))
    const app = await open('?src=/bad.json')
    await settle()
    expect(app.get('[data-load-error]').text()).toContain('不是有效的 JSON')
  })
  test('src 是 JSON 但不是 session 格式時顯示格式錯誤', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"hello":1}', { headers: { 'content-type': 'application/json' } }))
    const app = await open('?src=/other.json')
    await settle()
    expect(app.get('[data-load-error]').text()).toContain('這不是 session 紀錄檔')
  })
  test('src 網路錯誤時顯示無法連線', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
    const app = await open('?src=/sessions/a/session.json')
    await settle()
    expect(app.get('[data-load-error]').text()).toContain('無法連線')
  })
  test('0 個要求顯示空狀態', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ format: 'claude-session', version: 1, title: '空的', turns: [], agents: [] })))
    const app = await open('?src=/empty.json')
    await settle()
    expect(app.get('[data-empty]').text()).toContain('沒有任何使用者要求')
    expect(app.get('[data-stat="turns"] .stat-n').text()).toBe('0')
  })
})

describe('App：範例 session', () => {
  test('標頭與四個統計數字', async () => {
    const app = await open('?sample')
    const meta = app.get('.meta').text()
    expect(meta).toContain('2026-12-20 10:02 – 11:14')
    expect(meta).toContain('分支（2）')
    expect(meta).toContain('3f9c2a71')
    expect(app.get('[data-stat="turns"] .stat-n').text()).toBe('4')
    expect(app.get('[data-stat="agents"]').text()).toContain('1 執行中、1 已停止')
    expect(app.get('[data-stat="tools"] .stat-n').text()).toBe('34')
    expect(app.get('[data-stat="duration"] .stat-n').text()).toBe('1 小時 12 分')
    expect(app.get('[data-running-notice]').text()).toContain('匯出時有 1 個 subagent 仍在執行')
    expect(app.get('.chain [data-session-link="prev"]').attributes('href')).toBe('?sample=8a41d0e2')
  })
  test('系統標記預設隱藏，勾選後出現', async () => {
    const app = await open('?sample')
    expect(app.get('.side').text()).toContain('已隱藏 3 筆')
    expect(app.findAll('[data-item="system"]')).toHaveLength(0)
    await app.get('[data-toggle="system"]').setValue(true)
    expect(app.findAll('[data-item="system"]')).toHaveLength(3)
  })
  test('全部展開作用到群組內的工具呼叫與之後開啟的抽屜', async () => {
    const app = await open('?sample')
    await app.findAll('.side button').find((b) => b.text() === '全部展開')!.trigger('click')
    await settle()
    expect(app.findAll('[data-conversation] .tsum[aria-expanded="false"]:not([disabled]), [data-conversation] .fold[aria-expanded="false"]')).toHaveLength(0)
    await app.get('#agent-2 [data-open-drawer]').trigger('click')
    await settle()
    expect(app.findAll('[role="dialog"] .tsum[aria-expanded="false"]:not([disabled])')).toHaveLength(0)
    expect(app.findAll('[role="dialog"] .tsum').length).toBeGreaterThan(3)
  })
  test('沒有系統標記時不顯示「已隱藏 0 筆」', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ...SAMPLE, turns: SAMPLE.turns.map((t) => ({ ...t, items: t.items.filter((i) => i.kind !== 'system') })) })))
    const app = await open('?src=/no-system.json')
    await settle()
    expect(app.get('.side').text()).not.toContain('已隱藏')
  })
  test('「顯示」篩選與「顯示工具呼叫」', async () => {
    const app = await open('?sample')
    expect(app.findAll('[data-conversation] [data-agent]')).toHaveLength(4)
    await app.findAll('.seg input')[1].setValue(true) // 只看對話
    expect(app.findAll('[data-conversation] [data-agent]')).toHaveLength(0)
    expect(app.findAll('[data-item="user"]')).toHaveLength(4)
    await app.findAll('.seg input')[2].setValue(true) // 只看 agent
    expect(app.findAll('[data-conversation] [data-agent]')).toHaveLength(4)
    expect(app.findAll('[data-item="user"]')).toHaveLength(0)
    await app.findAll('.seg input')[0].setValue(true)
    await app.get('[data-toggle="tools"]').setValue(false)
    expect(app.findAll('[data-conversation] [data-tool], [data-conversation] [data-tool-group]')).toHaveLength(0)
  })
  test('搜尋：計數、下一個／上一個、mark.cur、無符合', async () => {
    const app = await open('?sample')
    await app.get('[data-search]').setValue('contrast')
    await settle()
    const status = () => app.get('[data-search-status]').text()
    const marks = app.findAll('[data-conversation] mark[data-hit]')
    expect(status()).toContain(`1 / ${marks.length} 個符合`)
    expect(marks.length).toBeGreaterThan(2)
    expect(marks[0].classes()).toContain('cur')
    await app.get('[data-search]').trigger('keydown', { key: 'Enter' })
    expect(status()).toContain(`2 / ${marks.length}`)
    expect(app.findAll('mark.cur')).toHaveLength(1)
    await app.get('[data-search]').trigger('keydown', { key: 'Enter', shiftKey: true })
    await app.get('[data-search]').trigger('keydown', { key: 'Enter', shiftKey: true })
    expect(status()).toContain(`${marks.length} / ${marks.length}`)
    await app.get('[data-search]').setValue('zzz(*<')
    await settle()
    expect(status()).toContain('沒有符合的內容')
    await app.get('[data-search]').setValue('')
    await settle()
    expect(app.findAll('mark').length).toBe(0)
  })
  test('按 / 聚焦搜尋框', async () => {
    const app = await open('?sample')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '/' }))
    expect(document.activeElement).toBe(app.get('[data-search]').element)
  })
  test('抽屜：開啟、Esc 關閉後焦點回到按鈕', async () => {
    const app = await open('?sample')
    const btn = app.get('#agent-2 [data-open-drawer]')
    ;(btn.element as HTMLElement).focus()
    await btn.trigger('click')
    await settle()
    expect(app.get('[role="dialog"]').attributes('data-drawer')).toBe('2')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await settle()
    expect(app.find('[role="dialog"]').exists()).toBe(false)
    expect(document.activeElement).toBe(btn.element)
  })
  test('抽屜開著時搜尋只算抽屜內', async () => {
    const app = await open('?sample')
    await app.get('#agent-2 [data-open-drawer]').trigger('click')
    await settle()
    await app.get('[data-search]').setValue('built in')
    await settle()
    expect(app.get('[data-search-status]').text()).toContain('1 / 1 個符合（完整過程內）')
  })
  test('配色：自動 → 淺色 → 深色，存進 localStorage', async () => {
    const app = await open('?sample')
    const btn = app.get('[data-theme-toggle]')
    expect(btn.text()).toBe('配色：自動')
    await btn.trigger('click')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    await btn.trigger('click')
    expect(btn.text()).toBe('配色：深色')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    await btn.trigger('click')
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })
  test('localStorage 丟錯時配色仍可切換', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const app = await open('?sample')
    await app.get('[data-theme-toggle]').trigger('click')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })
})
