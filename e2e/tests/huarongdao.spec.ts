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

test('解開華容道後送出過關訊息', about('以 BFS 求出最短解實際破關，確認畫面顯示「過關！」與步數，並送出「華容道過關」訊息到 mock-sentry。'), async ({ page, request }) => {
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
  await snap(page, '過關畫面')

  const event = await waitForEvent(request, `華容道過關（${steps.length} 步）`)
  expect(event.level).toBe('info')
})
