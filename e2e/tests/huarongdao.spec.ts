import { test, expect, type Page } from '@playwright/test'
import { HUARONGDAO } from '../urls'
import { about, clearEvents, getBreadcrumbs, snap, solve, waitForEvent } from './helpers'

const KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' } as const

const piece = (page: Page, id: string) => page.locator(`[data-piece="${id}"]`)

test.beforeEach(async ({ page, request }) => {
  await clearEvents(request)
  await page.goto(HUARONGDAO)
})

test('移動棋子會更新位置與步數', about('選取兵並按 → 移動，確認棋子移到下一格、步數變為 1。'), async ({ page }) => {
  await piece(page, 'soldier3').click()
  await page.getByRole('button', { name: '→' }).click()

  await expect(piece(page, 'soldier3')).toHaveCSS('grid-column-start', '2')
  await expect(page.getByText('步數：1')).toBeVisible()
  await snap(page, '移動後的盤面')
})

test('無法移動時顯示提示且不計步數', about('選取曹操往上移動（被擋住），確認顯示「無法往該方向移動」的提示，步數維持 0。'), async ({ page }) => {
  await piece(page, 'caocao').click()
  await page.keyboard.press('ArrowUp')

  await expect(page.getByText('曹操 無法往該方向移動')).toBeVisible()
  await expect(page.getByText('步數：0')).toBeVisible()
  await snap(page, '無法移動的提示')
})

test('測試錯誤連同遊戲 breadcrumbs 送到 mock-sentry', about('移動兵、嘗試移動曹操後送出測試錯誤，確認 mock-sentry 收到錯誤，breadcrumbs 依序記錄遊戲操作（含 warning）與點擊的 data-sentry-id。'), async ({ page, request }) => {
  await piece(page, 'soldier3').click()
  await page.keyboard.press('ArrowRight')
  await piece(page, 'caocao').click()
  await page.keyboard.press('ArrowUp')
  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  await snap(page, '送出測試錯誤時的盤面')

  const event = await waitForEvent(request, 'Error: 華容道測試錯誤（第 1 步）')
  expect(event.level).toBe('error')

  const breadcrumbs = await getBreadcrumbs(request, event.id)
  const game = breadcrumbs.filter((b) => b.category?.startsWith('game.'))
  expect(game.map((b) => [b.category, b.level, b.message])).toEqual([
    ['game.select', 'info', '選取 兵'],
    ['game.move', 'info', '兵 往 right 移動'],
    ['game.select', 'info', '選取 曹操'],
    ['game.move', 'warning', '曹操 無法往 up 移動'],
  ])

  // ui.click targets are serialized with their data-sentry-id
  const clicked = breadcrumbs
    .filter((b) => b.category === 'ui.click')
    .map((b) => b.message?.match(/data-sentry-id="([^"]*)"[^>]*$/)?.[1])
  expect(clicked).toEqual(['piece-soldier3', 'piece-caocao', 'throw-test-error'])
})

test('解開華容道後送出過關訊息', about('以 BFS 求出最短解實際破關，確認畫面顯示「過關！」、過關橫幅（步數與「再玩一次」）、棋子停用，並送出「華容道過關」訊息到 mock-sentry；按「再玩一次」回到初始盤面並記錄 game.reset。'), async ({ page, request }) => {
  test.slow()
  const steps = solve()

  let selected: string | null = null
  for (const step of steps) {
    if (step.piece !== selected) {
      await piece(page, step.piece).click()
      selected = step.piece
    }
    await page.keyboard.press(KEYS[step.dir])
  }

  await expect(page.getByText('過關！')).toBeVisible()
  await expect(page.getByText(`步數：${steps.length}`)).toBeVisible()
  const banner = page.getByRole('region', { name: '恭喜破關' })
  await expect(banner).toContainText(`共 ${steps.length} 步`)
  const again = banner.getByRole('button', { name: '再玩一次' })
  await expect(again).toBeFocused()
  await expect(again).toHaveAttribute('data-sentry-id', 'play-again')
  await expect(piece(page, 'caocao')).toBeDisabled()
  await expect(piece(page, 'soldier1')).toHaveCSS('cursor', 'default')
  await snap(page, '過關畫面')

  const event = await waitForEvent(request, `華容道過關（${steps.length} 步）`)
  expect(event.level).toBe('info')

  await again.click()
  await expect(banner).toBeHidden()
  await expect(page.getByText('步數：0')).toBeVisible()
  await expect(piece(page, 'caocao')).toBeEnabled()
  await expect(piece(page, 'caocao')).toHaveCSS('grid-column-start', '2')
  await snap(page, '再玩一次後的盤面')

  // 下一筆事件帶出「再玩一次」的 breadcrumb 與點擊的 data-sentry-id
  await page.getByRole('button', { name: '回報目前狀態' }).click()
  const report = await waitForEvent(request, '華容道目前狀態回報')
  const breadcrumbs = await getBreadcrumbs(request, report.id)
  expect(breadcrumbs.filter((b) => b.category === 'game.reset').map((b) => b.message)).toEqual(['再玩一次'])
  expect(breadcrumbs.some((b) => b.category === 'ui.click' && b.message?.includes('data-sentry-id="play-again"'))).toBe(true)
})

test('按鈕符合觸控大小，空格可用鍵盤操作，狀態可被報讀', about('方向鍵與工具按鈕至少 44×44px；提示改為「把曹操移到底部的出口」；選取棋子後 aria-pressed 為 true；從兵按 Tab 聚焦右邊的空格並按 Enter 移動棋子，焦點回到移動的兵；無法移動的提示出現在 aria-live 的狀態列。'), async ({ page }) => {
  await expect(page.locator('.hint')).toContainText('把曹操移到底部的出口即過關')

  for (const id of ['move-up', 'move-left', 'move-down', 'move-right', 'reset', 'report-state', 'throw-test-error']) {
    const box = await page.locator(`[data-sentry-id="${id}"]`).boundingBox()
    expect(box, id).not.toBeNull()
    expect(box!.height, `${id} 高度`).toBeGreaterThanOrEqual(44)
    expect(box!.width, `${id} 寬度`).toBeGreaterThanOrEqual(44)
  }

  await expect(piece(page, 'soldier3')).toHaveAttribute('aria-pressed', 'false')
  await piece(page, 'soldier3').click()
  await expect(piece(page, 'soldier3')).toHaveAttribute('aria-pressed', 'true')

  // 空格是 button：從兵按 Tab 聚焦右邊的空格（Tab 順序與盤面一致），按 Enter 兵往右移一格，焦點回到兵
  const cell = page.getByRole('button', { name: '空格（第 2 欄、第 5 列）' })
  await expect(piece(page, 'soldier3')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(cell).toBeFocused()
  await snap(page, '鍵盤聚焦空格')
  await page.keyboard.press('Enter')
  await expect(piece(page, 'soldier3')).toHaveCSS('grid-column-start', '2')
  await expect(page.getByText('步數：1')).toBeVisible()
  await expect(piece(page, 'soldier3')).toBeFocused()

  await piece(page, 'caocao').click()
  await page.getByRole('button', { name: '↑' }).click()
  const status = page.getByRole('status')
  await expect(status).toHaveAttribute('aria-live', 'polite')
  await expect(status).toContainText('曹操 無法往該方向移動')
  await snap(page, '觸控大小與狀態列')
})

test('系統為深色模式時改用深色配色', about('以 prefers-color-scheme: dark 開啟遊戲，確認頁面背景與按鈕改用深色 token，棋子文字仍是深色（在淺色棋子上可讀）。'), async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(28, 25, 23)')
  await expect(page.locator('[data-sentry-id="reset"]')).toHaveCSS('background-color', 'rgb(42, 37, 35)')
  await expect(piece(page, 'soldier1')).toHaveCSS('color', 'rgb(59, 53, 65)')
  await piece(page, 'guanyu').click()
  await snap(page, '深色模式')
})
