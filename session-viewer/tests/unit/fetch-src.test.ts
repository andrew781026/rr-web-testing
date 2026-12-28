import { describe, expect, test, vi } from 'vitest'
import { fetchSessionText, looksLikeHtml } from '../../src/lib/fetch-src'

const URL_ = new URL('http://localhost/sessions/a/session.json')
const LABEL = '/sessions/a/session.json'
const stub = (res: Response | Error) =>
  vi.fn(async () => {
    if (res instanceof Error) throw res
    return res
  }) as unknown as typeof fetch

describe('looksLikeHtml', () => {
  test('content-type 是 text/html', () => {
    expect(looksLikeHtml('text/html; charset=utf-8', '{}')).toBe(true)
    expect(looksLikeHtml('TEXT/HTML', '')).toBe(true)
  })
  test('內容以 <!doctype 或 <html 開頭（忽略前置空白與大小寫）', () => {
    expect(looksLikeHtml(null, '\n  <!DOCTYPE html><html></html>')).toBe(true)
    expect(looksLikeHtml('application/octet-stream', '<html lang="zh-Hant">')).toBe(true)
  })
  test('JSON 與其他文字不是 HTML', () => {
    expect(looksLikeHtml('application/json', '{"format":"claude-session"}')).toBe(false)
    expect(looksLikeHtml(null, '{not json')).toBe(false)
    expect(looksLikeHtml('text/plain', '<div>')).toBe(false)
    expect(looksLikeHtml('application/xhtml+xml', '{}')).toBe(false)
  })
})

describe('fetchSessionText', () => {
  test('成功時回傳原始文字，並以 same-origin 發請求', async () => {
    const f = stub(new Response('{"a":1}', { headers: { 'content-type': 'application/json' } }))
    expect(await fetchSessionText(URL_, LABEL, f)).toEqual({ ok: true, text: '{"a":1}' })
    expect(f).toHaveBeenCalledWith(URL_, { credentials: 'same-origin' })
  })
  test('404 顯示找不到檔案與使用者給的路徑', async () => {
    const r = await fetchSessionText(URL_, LABEL, stub(new Response('Not Found', { status: 404 })))
    expect(r).toEqual({ ok: false, error: `找不到檔案：${LABEL}` })
  })
  test('200 但回的是 SPA fallback 的 index.html 也當作找不到', async () => {
    const html = new Response('<!doctype html><html><body><div id="app"></div></body></html>', { headers: { 'content-type': 'text/html' } })
    expect(await fetchSessionText(URL_, LABEL, stub(html))).toEqual({ ok: false, error: `找不到檔案：${LABEL}` })
  })
  test('200 沒有 content-type 但內容是 HTML 也當作找不到', async () => {
    const html = new Response('  <html><head></head></html>')
    html.headers.delete('content-type')
    expect(await fetchSessionText(URL_, LABEL, stub(html))).toEqual({ ok: false, error: `找不到檔案：${LABEL}` })
  })
  test('其他 HTTP 錯誤顯示狀態碼', async () => {
    const r = await fetchSessionText(URL_, LABEL, stub(new Response('oops', { status: 500 })))
    expect(r).toEqual({ ok: false, error: `讀取 ${LABEL} 失敗（HTTP 500）。` })
  })
  test('網路錯誤（fetch 丟例外）顯示無法連線', async () => {
    const r = await fetchSessionText(URL_, LABEL, stub(new TypeError('Failed to fetch')))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('無法連線')
  })
  test('壞掉的 JSON（非 HTML）原樣交給解析器處理', async () => {
    const r = await fetchSessionText(URL_, LABEL, stub(new Response('{not json', { headers: { 'content-type': 'application/json' } })))
    expect(r).toEqual({ ok: true, text: '{not json' })
  })
})
