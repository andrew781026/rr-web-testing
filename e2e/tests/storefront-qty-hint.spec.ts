import { test, expect, type Page } from '@playwright/test'
import { STOREFRONT } from '../urls'
import { about, clearEvents, getBreadcrumbs, snap, waitForApi, waitForEvent } from './helpers'

// QA acceptance for the product-page invalid-quantity hint (design option A, artboards
// SfQtyInvalid / SfQtyHintOptions): keyboard flow, exact layout and styling, mobile width, and that
// invalid adds send nothing to mock-sentry. The mouse flow is covered by storefront-improvements.spec.ts.

interface StoredLog {
  message: string
  attributes: Record<string, unknown>
}

test.beforeEach(async ({ request }) => {
  await clearEvents(request)
})

const badge = (page: Page) => page.locator('.cart-link .badge')
const qtyInput = (page: Page) => page.getByLabel('數量', { exact: true })
const hint = (page: Page) => page.locator('#qty-error')
const addButton = (page: Page) => page.getByRole('button', { name: '加入購物車' })
const HINT = '請輸入 1 以上的整數'
const DANGER = 'rgb(185, 28, 28)'

async function openDetail(page: Page, id: string) {
  await page.goto(STOREFRONT)
  await page.locator(`[data-sentry-id="product-${id}"]`).click()
  await expect(qtyInput(page)).toBeVisible()
}

/** Counts every toast the page shows from now on (the toast hides itself after 3s). */
async function countToasts(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __toasts: string[] }
    w.__toasts = []
    new MutationObserver(() => {
      const t = document.querySelector('.toast-region .toast')
      if (t && w.__toasts.at(-1) !== t.textContent) w.__toasts.push(t.textContent ?? '')
    }).observe(document.querySelector('.toast-region')!, { childList: true, subtree: true, characterData: true })
  })
  return () => page.evaluate(() => (window as unknown as { __toasts: string[] }).__toasts)
}

/** Replaces the input's value by keyboard only (select all + type), without leaving the field. */
async function typeQty(page: Page, value: string) {
  await qtyInput(page).focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Backspace')
  if (value) await page.keyboard.type(value)
}

test('鍵盤操作：輸入中不提示，Tab 離開才提示，Enter 按加入不加入且焦點回輸入框，改成正整數後可加入', about('正面＋反面（鍵盤）：LED 檯燈詳情頁只用鍵盤把數量改成 0，輸入途中沒有提示也沒有 aria-invalid；按 Tab 離開輸入框（change）後出現提示、焦點在按鈕上，按 Enter 不加入（徽章 0、沒有 toast）、焦點回到輸入框、按鈕仍可按；接著逐字輸入 3，提示在離開欄位前就消失，Tab 到按鈕按空白鍵加入 3 件。'), async ({ page }) => {
  await openDetail(page, 'lamp')
  const toasts = await countToasts(page)

  await typeQty(page, '0')
  await expect(hint(page)).toHaveCount(0)
  await expect(qtyInput(page)).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(qtyInput(page)).not.toHaveAttribute('aria-describedby', /.*/)

  await page.keyboard.press('Tab')
  await expect(addButton(page)).toBeFocused()
  await expect(hint(page)).toHaveText(HINT)
  await expect(qtyInput(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(qtyInput(page)).toHaveAccessibleDescription(HINT)

  await page.keyboard.press('Enter')
  await expect(qtyInput(page)).toBeFocused()
  await expect(addButton(page)).toBeEnabled()
  await expect(hint(page)).toBeVisible()
  await expect(badge(page)).toHaveText('0')
  await snap(page, '鍵盤：Enter 無效數量後焦點回輸入框')

  // the focused input is already selected-all by typeQty; typing a positive integer hides the hint at once
  await typeQty(page, '3')
  await expect(hint(page)).toHaveCount(0)
  await expect(qtyInput(page)).toBeFocused()
  await expect(qtyInput(page)).not.toHaveAttribute('aria-invalid', /.*/)
  await page.keyboard.press('Tab')
  await expect(hint(page)).toHaveCount(0)
  await page.keyboard.press(' ')
  await expect(badge(page)).toHaveText('3')
  expect(await toasts()).toEqual(['已加入購物車：LED 檯燈 ×3'])
  await snap(page, '鍵盤：改成 3 後加入')
})

test('提示的位置與樣式和設計稿一致：列下方 6px、左對齊、14px 紅字＋圓形圖示，輸入框紅色 2px 框、高度不變、聚焦外框仍在', about('正面（版面）：數量改成 0 離開輸入框，量測提示在輸入框＋按鈕列正下方 6px、左緣與輸入框對齊、字級 14px、顏色 --danger #b91c1c、前面是 aria-hidden 的圓形驚嘆號 svg；輸入框框線與 inset 陰影都是 #b91c1c（合計 2px）、高度與有效時相同；用鍵盤聚焦時仍顯示 2px 主色外框。提示消失後版面回到原本高度。'), async ({ page }) => {
  await openDetail(page, 'mug')
  const input = qtyInput(page)
  const validBox = (await input.boundingBox())!
  const row = page.locator('.qty-field .row')
  const validRowBox = (await row.boundingBox())!

  await input.fill('0')
  await input.blur()
  await expect(hint(page)).toBeVisible()
  const [inputBox, rowBox, hintBox] = [(await input.boundingBox())!, (await row.boundingBox())!, (await hint(page).boundingBox())!]
  // the row itself does not move or resize when the hint appears
  expect(rowBox).toEqual(validRowBox)
  expect(inputBox.height).toBe(validBox.height)
  expect(inputBox.height).toBeGreaterThanOrEqual(44)
  expect(Math.abs(hintBox.x - inputBox.x)).toBeLessThanOrEqual(1)
  expect(hintBox.y - (rowBox.y + rowBox.height)).toBeCloseTo(6, 0)

  const hintStyle = await hint(page).evaluate((el) => {
    const cs = getComputedStyle(el)
    const svg = el.querySelector('svg')!
    return {
      fontSize: cs.fontSize,
      color: cs.color,
      svgFirst: el.firstElementChild === svg,
      svgHidden: svg.getAttribute('aria-hidden'),
      circle: !!svg.querySelector('circle'),
      svgColor: getComputedStyle(svg).color,
    }
  })
  expect(hintStyle).toEqual({ fontSize: '14px', color: DANGER, svgFirst: true, svgHidden: 'true', circle: true, svgColor: DANGER })

  const inputStyle = await input.evaluate((el) => {
    const cs = getComputedStyle(el)
    return { borderColor: cs.borderTopColor, borderWidth: cs.borderTopWidth, shadow: cs.boxShadow }
  })
  expect(inputStyle.borderColor).toBe(DANGER)
  expect(inputStyle.borderWidth).toBe('1px')
  expect(inputStyle.shadow).toMatch(/rgb\(185, 28, 28\) 0px 0px 0px 1px inset/)
  await snap(page, '版面：提示在列下方 6px')

  // keyboard focus on the invalid input keeps the accent focus ring
  await addButton(page).focus()
  await page.keyboard.press('Shift+Tab')
  await expect(input).toBeFocused()
  const focus = await input.evaluate((el) => {
    const cs = getComputedStyle(el)
    return { style: cs.outlineStyle, width: cs.outlineWidth, color: cs.outlineColor, invalid: el.getAttribute('aria-invalid') }
  })
  expect(focus).toEqual({ style: 'solid', width: '2px', color: 'rgb(15, 118, 110)', invalid: 'true' })
  await snap(page, '版面：無效時聚焦仍有主色外框')

  await input.fill('1')
  await expect(hint(page)).toHaveCount(0)
  expect(await input.evaluate((el) => getComputedStyle(el).borderTopColor)).not.toBe(DANGER)
  expect((await row.boundingBox())!).toEqual(validRowBox)
})

test('手機寬度 375px：提示完整顯示、不造成水平捲動', about('正面（手機）：viewport 375×800 開馬克杯詳情頁，數量清空後按「加入購物車」，提示完整顯示在畫面內、文字不換到圖示下方、頁面沒有水平捲動，輸入框與按鈕仍在同一列（垂直置中）。'), async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await openDetail(page, 'mug')
  await qtyInput(page).fill('')
  await addButton(page).click()
  await expect(hint(page)).toHaveText(HINT)
  const box = (await hint(page).boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(375)
  // icon and text on one line: the hint is about one 14px line tall
  expect(box.height).toBeLessThan(30)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  const [inputBox, buttonBox] = [(await qtyInput(page).boundingBox())!, (await addButton(page).boundingBox())!]
  // same row (vertically centred); the button label may wrap at this width, which predates this change
  expect(Math.abs(inputBox.y + inputBox.height / 2 - (buttonBox.y + buttonBox.height / 2))).toBeLessThanOrEqual(1)
  expect(buttonBox.x).toBeGreaterThan(inputBox.x + inputBox.width)
  await snap(page, '手機 375px 數量錯誤提示')
})

test('滑鼠與鍵盤送出無效數量都不送 cart.add breadcrumb 或日誌，也不顯示 toast', about('反面（mock-sentry）：LED 檯燈詳情頁用滑鼠按、用鍵盤 Enter 各送出 0、-1、空白、1.5，都只顯示錯誤提示、沒有 toast、徽章 0；再加入 1 件。之後付款失敗事件的 breadcrumbs 只有一筆 cart.add（qty 1），關閉分頁後 mock-sentry 的日誌也只有一筆 cart.add，沒有 warning 等級的加入紀錄。'), async ({ page, request }) => {
  await openDetail(page, 'lamp')
  const toasts = await countToasts(page)
  for (const value of ['0', '-1', '', '1.5']) {
    await qtyInput(page).fill(value)
    await addButton(page).click()
    await expect(hint(page)).toBeVisible()
    await typeQty(page, value === '0' ? '-3' : '0')
    await addButton(page).focus()
    await page.keyboard.press('Enter')
    await expect(qtyInput(page)).toBeFocused()
    await expect(badge(page)).toHaveText('0')
  }
  expect(await toasts()).toEqual([])
  await qtyInput(page).fill('1')
  await addButton(page).click()
  await expect(badge(page)).toHaveText('1')
  expect(await toasts()).toEqual(['已加入購物車：LED 檯燈 ×1'])

  await page.getByRole('link', { name: /購物車/ }).click()
  await page.getByRole('link', { name: '前往結帳' }).click()
  await page.getByRole('button', { name: '模擬付款失敗' }).click()
  const event = await waitForEvent(request, 'Error: 付款失敗：金流回應 402（1 件，NT$ 1,290）')
  const crumbs = await getBreadcrumbs(request, event.id)
  const adds = crumbs.filter((b) => b.category === 'cart.add')
  expect(adds.map((b) => [b.level, b.data?.qty])).toEqual([['info', 1]])
  await snap(page, '只送出一筆 cart.add')

  // hiding the page flushes the batched logs
  await page.close()
  const logs = await waitForApi(
    request,
    '/api/logs',
    (all: StoredLog[]) => (all.some((l) => l.attributes.category === 'cart.add') ? all : undefined),
    'cart.add log never reached mock-sentry',
  )
  expect(logs.filter((l) => l.attributes.category === 'cart.add').map((l) => l.attributes.qty)).toEqual([1])
})

test('有效數量離開輸入框不提示；提示消失後再打無效值也要離開才出現；購物車頁沒有這個提示', about('反面（邊界）：數量改成 4 離開輸入框不出現提示；改成 1.5 離開後出現，改成 2 消失，再逐字改成 0 時（還沒離開）不會重新出現，離開後才出現。加入 2 件後到購物車頁把數量清空離開，購物車頁不出現「請輸入 1 以上的整數」，數量恢復 2。'), async ({ page }) => {
  await openDetail(page, 'lamp')
  const input = qtyInput(page)
  await input.fill('4')
  await input.blur()
  await expect(hint(page)).toHaveCount(0)

  await input.fill('1.5')
  await input.blur()
  await expect(hint(page)).toBeVisible()
  await typeQty(page, '2')
  await expect(hint(page)).toHaveCount(0)
  await typeQty(page, '0')
  await expect(hint(page)).toHaveCount(0)
  await expect(input).not.toHaveAttribute('aria-invalid', /.*/)
  await input.blur()
  await expect(hint(page)).toBeVisible()

  await typeQty(page, '2')
  await addButton(page).click()
  await expect(badge(page)).toHaveText('2')
  await page.getByRole('link', { name: /購物車/ }).click()
  const cartQty = page.getByRole('spinbutton', { name: 'LED 檯燈 的數量' })
  await cartQty.fill('')
  await cartQty.blur()
  await expect(cartQty).toHaveValue('2')
  await expect(page.getByText(HINT)).toHaveCount(0)
  await expect(page.locator('.field-error')).toHaveCount(0)
  await snap(page, '購物車頁沒有數量錯誤提示')
})
