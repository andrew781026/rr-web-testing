import { test, expect, type Page } from '@playwright/test'
import { HUARONGDAO } from '../urls'
import { createInitialPieces, COLS, ROWS, DELTAS, type Piece } from '../../huarongdao/src/game/board'
import { about, clearEvents, getBreadcrumbs, snap, solve, waitForEvent, type Step } from './helpers'

// QA acceptance for the huarongdao keyboard fix (fix/huarongdao-keyboard): Tab order follows the board's
// reading order in any position, focus lands on the moved piece after a move from the board, the on-screen
// arrow buttons keep their own focus, the win moves focus to 「再玩一次」, and mouse users see no focus ring.

const piece = (page: Page, id: string) => page.locator(`[data-piece="${id}"]`)
const steps = (page: Page) => page.locator('.status')
const arrows = { up: '↑', down: '↓', left: '←', right: '→' } as const

const focusedId = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    return el?.getAttribute('data-piece') ?? el?.getAttribute('data-sentry-id') ?? el?.tagName ?? null
  })

/** Has the element a visible keyboard focus ring (the ::after dashed border)? */
const hasFocusRing = (page: Page, id: string) =>
  piece(page, id).evaluate((el) => getComputedStyle(el, '::after').content !== 'none' && el.matches(':focus-visible'))

/** Applies BFS steps to the opening position, as the game does. */
function apply(stepsToApply: Step[]): Piece[] {
  const pieces = createInitialPieces()
  for (const s of stepsToApply) {
    const p = pieces.find((q) => q.id === s.piece)!
    p.x += DELTAS[s.dir][0]
    p.y += DELTAS[s.dir][1]
  }
  return pieces
}

/** Expected Tab stops on the board: pieces by top-left cell and empty cells, row-major. */
function readingOrder(pieces: Piece[]): string[] {
  const items: { id: string; x: number; y: number }[] = pieces.map((p) => ({ id: p.id, x: p.x, y: p.y }))
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++)
      if (!pieces.some((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h)) items.push({ id: `cell-${x}-${y}`, x, y })
  return items.sort((a, b) => a.y - b.y || a.x - b.x).map((i) => i.id)
}

async function playByMouse(page: Page, list: Step[]) {
  for (const s of list) {
    await piece(page, s.piece).click()
    await page.getByRole('button', { name: arrows[s.dir], exact: true }).click()
  }
}

async function tabUntil(page: Page, id: string) {
  for (let i = 0; i < 40 && (await focusedId(page)) !== id; i++) await page.keyboard.press('Tab')
  expect(await focusedId(page)).toBe(id)
}

test.beforeEach(async ({ page, request }) => {
  await clearEvents(request)
  await page.goto(HUARONGDAO)
})

test('對局中途的 Tab 順序仍依盤面閱讀順序', about('正面：以 BFS 解法用滑鼠走 12 步讓盤面大幅改變，再從頁首按 Tab 走過盤面，焦點順序與依目前盤面算出的閱讀順序（左上角先列後欄，含空格）完全一致；之後才到方向按鈕與工具列。'), async ({ page }) => {
  const solution = solve()
  const played = solution.slice(0, 12)
  await playByMouse(page, played)
  await expect(steps(page)).toContainText('步數：12')
  const expected = readingOrder(apply(played))

  await page.locator('h1').click() // drop focus back to the start of the page
  const seen: (string | null)[] = []
  for (let i = 0; i < expected.length; i++) {
    await page.keyboard.press('Tab')
    seen.push(await focusedId(page))
  }
  expect(seen).toEqual(expected)
  await snap(page, '對局中途 Tab 走到盤面最後一格')
  await page.keyboard.press('Tab')
  expect(await focusedId(page)).toMatch(/^move-|^reset$/)
})

test('畫面上的方向按鈕移動後焦點留在按鈕上，可連按；鍵盤方向鍵移動後焦點在棋子上', about('正面：選取兵（soldier3）後 Tab 到「→」按鈕按 Enter，兵往右移、焦點仍在 move-right，再按 Enter 又移一格（不會掉到 body）；之後 Shift+Tab 回盤面選取兵、按方向鍵 ←，焦點留在兵上。mock-sentry 的事件 breadcrumbs 有三筆 game.move，且只因真的選取才有 game.select（程式移動焦點不會多送）。'), async ({ page, request }) => {
  await piece(page, 'soldier3').click()
  await tabUntil(page, 'move-right')
  await page.keyboard.press('Enter')
  await expect(piece(page, 'soldier3')).toHaveCSS('grid-column-start', '2')
  expect(await focusedId(page)).toBe('move-right')
  await page.keyboard.press('Enter')
  await expect(piece(page, 'soldier3')).toHaveCSS('grid-column-start', '3')
  expect(await focusedId(page)).toBe('move-right')
  await snap(page, '方向按鈕連按兩次焦點仍在按鈕')

  for (let i = 0; i < 40 && (await focusedId(page)) !== 'soldier3'; i++) await page.keyboard.press('Shift+Tab')
  await expect(piece(page, 'soldier3')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(piece(page, 'soldier3')).toHaveCSS('grid-column-start', '2')
  await expect(piece(page, 'soldier3')).toBeFocused()
  await expect(steps(page)).toContainText('步數：3')

  await page.getByRole('button', { name: '回報目前狀態' }).click()
  const event = await waitForEvent(request, '華容道目前狀態回報')
  const crumbs = await getBreadcrumbs(request, event.id)
  expect(crumbs.filter((b) => b.category === 'game.move').map((b) => b.data?.dir)).toEqual(['right', 'right', 'left'])
  expect(crumbs.filter((b) => b.category === 'game.select')).toHaveLength(1)
})

test('無法移動或點不相鄰空格時焦點不跳走、步數不變', about('反面：選取曹操後按 ↑（被上緣擋住），焦點留在曹操、步數 0、狀態列顯示無法移動；選取兵（soldier1）後 Tab 到不相鄰的空格（第 3 欄第 5 列以外的空格）按 Enter，棋子不動、焦點留在該空格、步數仍為 0。'), async ({ page }) => {
  await piece(page, 'caocao').click()
  await expect(piece(page, 'caocao')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(steps(page)).toContainText('步數：0')
  await expect(steps(page)).toContainText('曹操 無法往該方向移動')
  await expect(piece(page, 'caocao')).toBeFocused()

  // soldier4 sits at (3,4); cell (1,4) is two columns away, so Enter there must not move anything
  await piece(page, 'soldier4').click()
  await tabUntil(page, 'cell-1-4')
  await page.keyboard.press('Enter')
  await expect(steps(page)).toContainText('步數：0')
  await expect(piece(page, 'soldier4')).toHaveCSS('grid-column-start', '4')
  expect(await focusedId(page)).toBe('cell-1-4')
  await snap(page, '不相鄰空格不移動、焦點留在空格')
})

test('用鍵盤在空格完成最後一步時，焦點交給「再玩一次」而不是停用的棋子', about('反面／邊界：BFS 解法除最後一步外用滑鼠完成，最後一步（曹操移到出口）用 Tab 走到曹操移動方向上的空格按 Enter；過關後焦點在 play-again（不是已 disabled 的曹操、也不是 body），橫幅顯示步數，mock-sentry 收到過關訊息；按 Enter 再玩一次回到步數 0。'), async ({ page, request }) => {
  const solution = solve()
  const last = solution[solution.length - 1]
  expect(last.piece).toBe('caocao')
  await playByMouse(page, solution.slice(0, -1))
  const b = apply(solution.slice(0, -1)).find((p) => p.id === 'caocao')!
  // the empty cell next to the boss in the direction of the winning move
  const [cx, cy] = { up: [b.x, b.y - 1], down: [b.x, b.y + b.h], left: [b.x - 1, b.y], right: [b.x + b.w, b.y] }[last.dir]
  const target = `cell-${cx}-${cy}`

  await piece(page, 'caocao').click()
  await tabUntil(page, target)
  await page.keyboard.press('Enter')
  await expect(page.getByText('過關！')).toBeVisible()
  await expect(page.getByRole('button', { name: '再玩一次' })).toBeFocused()
  await expect(piece(page, 'caocao')).toBeDisabled()
  await expect(page.locator('.banner__text')).toHaveText(`共 ${solution.length} 步，曹操已抵達出口。`)
  await snap(page, '鍵盤完成最後一步後焦點在再玩一次')
  await waitForEvent(request, `華容道過關（${solution.length} 步）`)

  await page.keyboard.press('Enter')
  await expect(steps(page)).toContainText('步數：0')
})

test('滑鼠操作不顯示鍵盤焦點虛線框，選取外框不變', about('反面：只用滑鼠點兵（soldier3）再點右邊的空格移動，焦點雖交給移動的兵，但不出現 :focus-visible 的虛線框（只保留選取的藍色實線外框）；改用 Tab 聚焦時才出現虛線框。'), async ({ page }) => {
  await piece(page, 'soldier3').click()
  await page.locator('[data-sentry-id="cell-1-4"]').click()
  await expect(piece(page, 'soldier3')).toHaveCSS('grid-column-start', '2')
  await expect(piece(page, 'soldier3')).toHaveCSS('outline-style', 'solid')
  expect(await hasFocusRing(page, 'soldier3')).toBe(false)
  await snap(page, '滑鼠移動後沒有焦點虛線框')

  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(piece(page, 'soldier3')).toBeFocused()
  expect(await hasFocusRing(page, 'soldier3')).toBe(true)
  await expect(piece(page, 'soldier3')).toHaveCSS('outline-style', 'solid')
  await snap(page, '鍵盤聚焦後出現虛線框')
})
