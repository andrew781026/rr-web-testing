import { test, expect, type Page } from '@playwright/test'
import { HUARONGDAO } from '../urls'
import { about, clearEvents, getBreadcrumbs, snap, solve, waitForApi, waitForEvent } from './helpers'

// QA acceptance for the huarongdao improvements from the design canvas (44px touch targets, keyboard /
// screen-reader support, hint wording, solved banner with 「再玩一次」, dark mode).
// Positive and negative cases; the existing flows stay covered by huarongdao.spec.ts.

const piece = (page: Page, id: string) => page.locator(`[data-piece="${id}"]`)
const steps = (page: Page) => page.locator('.status')

test.beforeEach(async ({ page, request }) => {
  await clearEvents(request)
  await page.goto(HUARONGDAO)
})

/** Plays the BFS solution through the arrow buttons. */
async function solveGame(page: Page) {
  const keys = { up: '↑', down: '↓', left: '←', right: '→' } as const
  for (const s of solve()) {
    await piece(page, s.piece).click()
    await page.getByRole('button', { name: keys[s.dir], exact: true }).click()
  }
  await expect(page.getByText('過關！')).toBeVisible()
}

/** Every visible interactive element carries a data-sentry-id. */
async function expectSentryIds(page: Page) {
  const missing = await page.$$eval('a, button, input, select, textarea, [role="button"], [tabindex]', (els) =>
    els
      .filter((el) => (el as HTMLElement).offsetParent !== null && !el.hasAttribute('data-sentry-id'))
      .map((el) => el.outerHTML.slice(0, 120)),
  )
  expect(missing, 'interactive elements without data-sentry-id').toEqual([])
}

test('只用鍵盤：Tab／Shift+Tab 走到棋子與空格，Enter 選取、Space 在空格移動，方向鍵也能移動', about('正面：不使用滑鼠，以 Tab 走到兵（soldier3）按 Enter 選取（aria-pressed=true），再 Shift+Tab 到它右邊的空格按 Space 移動一格；接著按 → 再移動；步數與 game.select／game.move breadcrumbs 都正確送到 mock-sentry。'), async ({ page, request }) => {
  // Tab until the soldier at the bottom-left has focus
  for (let i = 0; i < 30 && !(await piece(page, 'soldier3').evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(piece(page, 'soldier3')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(piece(page, 'soldier3')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[aria-pressed="true"]')).toHaveCount(1)

  // the empty cells are reachable with the keyboard too (they come before the pieces in the DOM, so Shift+Tab)
  const cell = page.getByRole('button', { name: '空格（第 2 欄、第 5 列）' })
  for (let i = 0; i < 30 && !(await cell.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Shift+Tab')
  }
  await expect(cell).toBeFocused()
  await snap(page, 'Tab 聚焦到空格')
  await page.keyboard.press('Space')
  await expect(piece(page, 'soldier3')).toHaveCSS('grid-column-start', '2')
  await expect(steps(page)).toContainText('步數：1')

  await page.keyboard.press('ArrowRight')
  await expect(piece(page, 'soldier3')).toHaveCSS('grid-column-start', '3')
  await expect(steps(page)).toContainText('步數：2')

  await page.getByRole('button', { name: '回報目前狀態' }).click()
  const event = await waitForEvent(request, '華容道目前狀態回報')
  const crumbs = (await getBreadcrumbs(request, event.id)).filter((b) => b.category?.startsWith('game.'))
  expect(crumbs.map((b) => [b.category, b.message])).toEqual([
    ['game.select', '選取 兵'],
    ['game.move', '兵 往 right 移動'],
    ['game.move', '兵 往 right 移動'],
  ])
})

test('空格與方向鍵不會造成非法移動：未選取、不相鄰或被擋住時步數不變', about('反面：沒有選取棋子時方向鍵按鈕停用、點空格與按方向鍵都不會移動；選取兵後按不相鄰的空格不移動也不計步；選取曹操往上被擋住時 aria-live 狀態列顯示提示、步數維持 0，提示是 warning 等級的 game.move 日誌。'), async ({ page, request }) => {
  for (const name of ['↑', '↓', '←', '→']) await expect(page.getByRole('button', { name, exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '空格（第 2 欄、第 5 列）' }).click()
  await page.keyboard.press('ArrowLeft')
  await expect(steps(page)).toContainText('步數：0')

  await piece(page, 'soldier3').click() // bottom-left soldier at (0,4); cell (2,4) is not adjacent
  await page.getByRole('button', { name: '空格（第 3 欄、第 5 列）' }).click()
  await expect(steps(page)).toContainText('步數：0')
  await expect(piece(page, 'soldier3')).toHaveCSS('grid-column-start', '1')

  await piece(page, 'caocao').click()
  await expect(piece(page, 'soldier3')).toHaveAttribute('aria-pressed', 'false')
  await expect(piece(page, 'caocao')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '↑', exact: true }).click()
  const status = page.getByRole('status')
  await expect(status).toHaveAttribute('aria-live', 'polite')
  await expect(status).toContainText('曹操 無法往該方向移動')
  await expect(status).toContainText('步數：0')
  await snap(page, '被擋住的提示在狀態列')

  await waitForApi(
    request,
    '/api/logs',
    (logs: { level: string; message: string }[]) => logs.find((l) => l.message === '曹操 無法往 up 移動' && l.level === 'warn'),
    'blocked-move warning log never reached mock-sentry',
  )
})

test('過關後棋子、空格與方向鍵都不再反應，「再玩一次」記錄日誌與 breadcrumb', about('反面：破關後點棋子、點空格、按方向鍵都不改變步數也不送出 game.select／game.move；棋子與空格為 disabled、無可點游標；畫面上所有互動元素（含「再玩一次」）都有 data-sentry-id，橫幅文案與步數一致。正面：按「再玩一次」後回到初始盤面，mock-sentry 收到「再玩一次」的 game.reset 日誌，之後的事件 breadcrumb 也記錄「點擊 play-again」。'), async ({ page, request }) => {
  test.slow()
  await solveGame(page)
  const total = solve().length
  await expect(page.getByRole('region', { name: '恭喜破關' })).toContainText(`共 ${total} 步`)
  await expectSentryIds(page)

  // nothing on the board reacts any more
  const before = await page.locator('.board').innerHTML()
  await piece(page, 'soldier1').click({ force: true })
  const cells = page.locator('.cell')
  for (let i = 0; i < (await cells.count()); i++) {
    await expect(cells.nth(i)).toBeDisabled()
    await cells.nth(i).click({ force: true })
  }
  for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) await page.keyboard.press(k)
  await expect(steps(page)).toContainText(`步數：${total}`)
  expect(await page.locator('.board').innerHTML()).toBe(before)
  for (const id of ['caocao', 'guanyu', 'soldier1']) await expect(piece(page, id)).toBeDisabled()
  await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0)
  await snap(page, '過關後盤面停用')

  await page.getByRole('button', { name: '再玩一次' }).click()
  await expect(page.getByRole('region', { name: '恭喜破關' })).toHaveCount(0)
  await expect(steps(page)).toContainText('步數：0')
  await expect(page.locator('.cell:disabled')).toHaveCount(0)
  await waitForApi(
    request,
    '/api/logs',
    (logs: { message: string; attributes: Record<string, unknown> }[]) => logs.find((l) => l.message === '再玩一次' && l.attributes.category === 'game.reset'),
    '再玩一次 log never reached mock-sentry',
  )

  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  const event = await waitForEvent(request, 'Error: 華容道測試錯誤（第 0 步）')
  const crumbs = await getBreadcrumbs(request, event.id)
  // no game.select / game.move after the winning move
  const game = crumbs.filter((b) => b.category?.startsWith('game.'))
  expect(game.at(-1)).toMatchObject({ category: 'game.reset', message: '再玩一次' })
  // the SDK keeps only the last 100 breadcrumbs, so check the one before the reset is the winning move
  expect(game.at(-2)).toMatchObject({ category: 'game.move', data: expect.objectContaining({ moves: total }) })
  expect(crumbs.some((b) => b.category === 'ui.click' && String(b.message).includes('play-again'))).toBe(true)
})

test('「重新開始」仍記錄「重新開始」，不會把 click 事件當成訊息', about('回歸：移動一步後按「重新開始」，畫面回到步數 0，送出的事件裡 game.reset breadcrumb 的訊息是「重新開始」（不是 [object PointerEvent]）。'), async ({ page, request }) => {
  await piece(page, 'soldier3').click()
  await page.getByRole('button', { name: '→', exact: true }).click()
  await page.getByRole('button', { name: '重新開始' }).click()
  await expect(steps(page)).toContainText('步數：0')
  await page.getByRole('button', { name: '回報目前狀態' }).click()
  const event = await waitForEvent(request, '華容道目前狀態回報')
  const resets = (await getBreadcrumbs(request, event.id)).filter((b) => b.category === 'game.reset')
  expect(resets.map((b) => b.message)).toEqual(['重新開始'])
})

test('手機寬度下按鈕至少 44px、盤面不超出畫面，深色模式的過關橫幅可讀', about('在 375px 寬、深色模式下開啟遊戲：方向鍵、工具按鈕與「再玩一次」都至少 44×44px，頁面沒有水平捲動，提示文案為「把曹操移到底部的出口即過關」；破關後橫幅標題與按鈕在深色背景上有足夠對比（≥ 4.5:1）。'), async ({ page }) => {
  test.slow()
  await page.setViewportSize({ width: 375, height: 800 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.reload()
  await expect(page.locator('.hint')).toHaveText('點選棋子後，用方向鍵、下方按鈕，或點旁邊的空格移動。把曹操移到底部的出口即過關。')
  const small = await page.$$eval('.controls button, .tools button', (els) =>
    els.map((el) => ({ id: el.getAttribute('data-sentry-id'), ...el.getBoundingClientRect().toJSON() })).filter((b) => b.width < 44 || b.height < 44),
  )
  expect(small).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await expectSentryIds(page)

  await solveGame(page)
  const again = page.getByRole('button', { name: '再玩一次' })
  const box = (await again.boundingBox())!
  expect(box.height).toBeGreaterThanOrEqual(44)
  const contrast = await page.evaluate(() => {
    const rgb = (s: string) => s.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number)
    const lum = (c: number[]) => {
      const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const ratio = (a: string, b: string) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
    const banner = document.querySelector('.banner')!
    const title = document.querySelector('.banner__title')!
    const button = document.querySelector('.banner__action')!
    const bg = getComputedStyle(banner).backgroundColor
    return {
      title: ratio(getComputedStyle(title).color, bg),
      text: ratio(getComputedStyle(banner).color, bg),
      button: ratio(getComputedStyle(button).color, getComputedStyle(button).backgroundColor),
    }
  })
  expect(contrast.title).toBeGreaterThanOrEqual(4.5)
  expect(contrast.text).toBeGreaterThanOrEqual(4.5)
  expect(contrast.button).toBeGreaterThanOrEqual(4.5)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await snap(page, '手機深色模式過關')
})
