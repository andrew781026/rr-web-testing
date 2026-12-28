import { expect, test } from '@playwright/test'
import { SESSION_VIEWER } from '../urls'
import { about, snap } from './helpers'

// 基本冒煙測試；完整驗收由 session-viewer-acceptance.spec.ts（qa）負責
test.describe('Session 紀錄檢視器', () => {
  test('開啟範例並檢視 agent 完整過程', about('載入畫面可開啟範例 session，標頭統計正確，抽屜可開關且不出現頁面錯誤'), async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto(SESSION_VIEWER)
    await expect(page.getByRole('button', { name: '看範例' })).toBeVisible()
    await snap(page, '載入畫面')
    await page.getByRole('button', { name: '看範例' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('儀表板加入深色模式切換')
    await expect(page.locator('[data-stat="turns"] .stat-n')).toHaveText('4')
    await expect(page.locator('[data-stat="tools"] .stat-n')).toHaveText('34')
    await snap(page, '範例 session')

    await page.locator('#agent-2').getByRole('button', { name: /開啟完整過程/ }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('#2 實作深色模式切換 · 完整過程')
    await snap(page, 'agent 完整過程抽屜')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    expect(errors).toEqual([])
  })

  test('src 指向不存在的檔案', about('?src= 指到不存在的 session.json 時（dev server 以 SPA fallback 回 200 + index.html），載入畫面顯示「找不到檔案」與路徑，而不是「不是有效的 JSON」'), async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto(`${SESSION_VIEWER}/?src=${encodeURIComponent('/sessions/does-not-exist/session.json')}`)
    const alert = page.locator('[data-load-error]')
    await expect(alert).toContainText('找不到檔案：/sessions/does-not-exist/session.json')
    await expect(alert).not.toContainText('不是有效的 JSON')
    await expect(page.getByRole('button', { name: '看範例' })).toBeVisible()
    await snap(page, '找不到檔案')
    expect(errors).toEqual([])
  })

  test('搜尋並切換符合處', about('在搜尋框輸入關鍵字後顯示符合數，Enter 切到下一個並標示目前位置'), async ({ page }) => {
    await page.goto(`${SESSION_VIEWER}/?sample`)
    await page.keyboard.press('/')
    await page.keyboard.type('contrast')
    const status = page.locator('[data-search-status]')
    await expect(status).toContainText(/^1 \/ \d+ 個符合/)
    await page.keyboard.press('Enter')
    await expect(status).toContainText(/^2 \/ \d+ 個符合/)
    await expect(page.locator('mark.cur')).toHaveCount(1)
    await snap(page, '搜尋 contrast')
  })
})
