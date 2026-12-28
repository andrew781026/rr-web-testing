// Session 紀錄檢視器：?src= 讀取失敗時的錯誤訊息（QA 驗收，正面與反面案例）。
// 「找不到」案例直接打 dev server，重現 SPA fallback 回 200 + index.html 的真實行為；
// 其他伺服器回應（純文字、非 session 的 JSON、500、斷線）以 page.route 模擬。fixture 都是合成資料。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page, type Route } from '@playwright/test'
import { SESSION_VIEWER } from '../urls'
import { about, snap } from './helpers'

const here = path.dirname(fileURLToPath(import.meta.url))
const FIXTURE = path.join(here, '../fixtures/session-viewer/acceptance.session.json')

/** 記錄頁面錯誤與對話框（alert 代表 HTML 注入成功），測試結束時應為空 */
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('dialog', (d) => {
    errors.push(`dialog: ${d.message()}`)
    void d.dismiss()
  })
  return errors
}

const loadError = (page: Page) => page.locator('[data-load-error]')
const openSrc = (page: Page, src: string) => page.goto(`${SESSION_VIEWER}/?src=${encodeURIComponent(src)}`)

/** 只攔截 /qa-src/ 底下的請求，其他（含不存在的路徑）交給真正的 dev server */
async function serve(page: Page, name: string, reply: (route: Route) => Promise<void>) {
  await page.route((url) => url.pathname === `/qa-src/${name}`, reply)
}

test.describe('Session 紀錄檢視器：?src= 的錯誤訊息', () => {
  test('src 指向存在的 session.json 正常開啟', about('正面：?src= 指到同網站、內容正確的合成 session.json 時直接開啟紀錄，不顯示錯誤'), async ({ page }) => {
    const errors = watchErrors(page)
    await serve(page, 'ok.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(FIXTURE, 'utf8') }))
    await openSrc(page, '/qa-src/ok.json')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('QA 驗收用合成 session')
    await expect(loadError(page)).toHaveCount(0)
    await snap(page, 'src 正常開啟')
    expect(errors).toEqual([])
  })

  test('dev server 對不存在的檔案回 index.html 時顯示找不到檔案', about('反面：不存在的路徑（巢狀路徑與相對路徑）被 dev server 的 SPA fallback 回成 200 + HTML，畫面顯示「找不到檔案：<原路徑>」，不顯示「不是有效的 JSON」，之後仍可用「看範例」開啟'), async ({ page }) => {
    const errors = watchErrors(page)
    for (const src of ['/sessions/qa-missing/session.json', 'qa-missing.json']) {
      // 先確認伺服器真的回 200 + HTML（這正是 bug 的成因），測試才有意義
      const res = await page.request.get(new URL(src, `${SESSION_VIEWER}/`).href)
      expect(res.status()).toBe(200)
      expect(res.headers()['content-type']).toContain('text/html')

      await openSrc(page, src)
      await expect(loadError(page)).toContainText(`找不到檔案：${src}`)
      await expect(loadError(page)).not.toContainText('不是有效的 JSON')
      await expect(page.locator('[data-load-screen]')).toBeVisible()
    }
    await snap(page, '找不到檔案')
    await page.getByRole('button', { name: '看範例' }).click()
    await expect(page.locator('[data-conversation]')).toBeVisible()
    await expect(loadError(page)).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('src 路徑含 HTML 時只以文字顯示', about('反面：src 路徑含 <script>、<img onerror> 時，錯誤訊息原樣顯示路徑文字，不產生標籤、不執行腳本、不跳對話框'), async ({ page }) => {
    const errors = watchErrors(page)
    const src = '/x/<script>window.__qaInjected=1</script><img src=x onerror="alert(1)">.json'
    await openSrc(page, src)
    await expect(loadError(page)).toContainText(`找不到檔案：${src}`)
    await expect(loadError(page).locator('script, img')).toHaveCount(0)
    expect(await page.evaluate(() => (window as unknown as { __qaInjected?: number }).__qaInjected)).toBeUndefined()
    await snap(page, 'src 路徑含 HTML')
    expect(errors).toEqual([])
  })

  test('src 內容不是 JSON 或不是 session 時顯示對應訊息', about('反面：伺服器回 200 的純文字顯示「不是有效的 JSON 檔」，回 200 但不是 session 格式的 JSON 顯示「這不是 session 紀錄檔」，兩者都不誤判為找不到檔案'), async ({ page }) => {
    const errors = watchErrors(page)
    await serve(page, 'notes.txt', (route) => route.fulfill({ status: 200, contentType: 'text/plain', body: 'QA 合成的純文字筆記，不是 JSON\n' }))
    await serve(page, 'other.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ name: 'qa', items: [1, 2] }) }))

    await openSrc(page, '/qa-src/notes.txt')
    await expect(loadError(page)).toContainText('不是有效的 JSON 檔')
    await expect(loadError(page)).not.toContainText('找不到檔案')
    await snap(page, 'src 不是 JSON')

    await openSrc(page, '/qa-src/other.json')
    await expect(loadError(page)).toContainText('這不是 session 紀錄檔')
    await expect(loadError(page)).not.toContainText('找不到檔案')
    await snap(page, 'src 不是 session 格式')
    expect(errors).toEqual([])
  })

  test('src 讀取時伺服器錯誤或斷線顯示對應訊息', about('反面：伺服器回 404 顯示找不到檔案、回 500 顯示含狀態碼的讀取失敗、連線中斷顯示「無法連線」，三種訊息不同，之後仍可選檔開啟'), async ({ page }) => {
    const errors = watchErrors(page)
    await serve(page, 'gone.json', (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' }))
    await serve(page, 'boom.json', (route) => route.fulfill({ status: 500, contentType: 'text/plain', body: 'error' }))
    await serve(page, 'offline.json', (route) => route.abort())

    await openSrc(page, '/qa-src/gone.json')
    await expect(loadError(page)).toContainText('找不到檔案：/qa-src/gone.json')

    await openSrc(page, '/qa-src/boom.json')
    await expect(loadError(page)).toContainText('HTTP 500')
    await expect(loadError(page)).not.toContainText('找不到檔案')

    await openSrc(page, '/qa-src/offline.json')
    await expect(loadError(page)).toContainText('無法連線')
    await expect(loadError(page)).not.toContainText('找不到檔案')
    await snap(page, 'src 無法連線')

    await page.locator('[data-file-input]').setInputFiles({ name: 'session.json', mimeType: 'application/json', buffer: fs.readFileSync(FIXTURE) })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('QA 驗收用合成 session')
    expect(errors).toEqual([])
  })
})
