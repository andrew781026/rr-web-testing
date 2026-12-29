import { test, expect, type Page } from '@playwright/test'
import { STOREFRONT } from '../urls'
import { about, clearEvents, getBreadcrumbs, snap, waitForApi, waitForEvent } from './helpers'

// QA acceptance for the storefront quantity validation fix (fix/storefront-qty-validation):
// cart.add() only accepts positive integers; the cart page keeps the old quantity for blank / decimal input.

interface StoredLog {
  message: string
  attributes: Record<string, unknown>
}

test.beforeEach(async ({ request }) => {
  await clearEvents(request)
})

const badge = (page: Page) => page.locator('.cart-link .badge')
const toastItem = (page: Page) => page.locator('.toast-region .toast')
const detailQty = (page: Page) => page.getByLabel('數量', { exact: true })

async function openDetail(page: Page, id: string) {
  await page.goto(STOREFRONT)
  await page.locator(`[data-sentry-id="product-${id}"]`).click()
  await expect(page).toHaveURL(new RegExp(`/products/${id}$`))
  await expect(detailQty(page)).toBeVisible()
}

/** Goes to checkout via in-page links and fires the payment failure error, returning its breadcrumbs. */
async function failPayment(page: Page, request: Parameters<typeof clearEvents>[0], title: string) {
  await page.getByRole('link', { name: /購物車/ }).click()
  await page.getByRole('link', { name: '前往結帳' }).click()
  await page.getByRole('button', { name: '模擬付款失敗' }).click()
  const event = await waitForEvent(request, title)
  return getBreadcrumbs(request, event.id)
}

test('詳情頁填正整數加入購物車：徽章、提示、breadcrumb 與日誌的數量都正確', about('正面：LED 檯燈詳情頁數量填 3 加入購物車，徽章為 3、提示「已加入購物車：LED 檯燈 ×3」，輸入框沒有 aria-invalid；再加入 2 件後徽章為 5。mock-sentry 收到兩筆 cart.add 日誌（qty 累計為 3、5），付款失敗事件的 breadcrumbs 也有這兩筆 cart.add。'), async ({ page, request }) => {
  await openDetail(page, 'lamp')
  await detailQty(page).fill('3')
  await expect(detailQty(page)).not.toHaveAttribute('aria-invalid', /.*/)
  await page.getByRole('button', { name: '加入購物車' }).click()
  await expect(badge(page)).toHaveText('3')
  await expect(toastItem(page)).toHaveText('已加入購物車：LED 檯燈 ×3')
  await snap(page, '加入 3 件')
  await detailQty(page).fill('2')
  await page.getByRole('button', { name: '加入購物車' }).click()
  await expect(badge(page)).toHaveText('5')
  await expect(toastItem(page)).toHaveText('已加入購物車：LED 檯燈 ×2')

  const logs = await waitForApi(
    request,
    '/api/logs',
    (all: StoredLog[]) => {
      const adds = all.filter((l) => l.attributes.category === 'cart.add')
      return adds.length >= 2 ? adds : undefined
    },
    'cart.add logs never reached mock-sentry',
  )
  expect(logs.map((l) => l.attributes.qty).sort()).toEqual([3, 5])

  const crumbs = await failPayment(page, request, 'Error: 付款失敗：金流回應 402（5 件，NT$ 6,450）')
  expect(crumbs.filter((b) => b.category === 'cart.add').map((b) => b.data?.qty)).toEqual([3, 5])
  await snap(page, '付款失敗事件數量正確')
})

test('詳情頁填 0、負數、空白、小數時不改購物車，不送 cart.add breadcrumb 或日誌', about('反面：LED 檯燈詳情頁依序填 0、-2、空白、1.5，每次按「加入購物車」後輸入框都標成 aria-invalid、徽章維持 0、沒有「已加入購物車」提示；再填 1 加入才成功。mock-sentry 只收到一筆 cart.add 日誌（qty 1），付款失敗事件的 breadcrumbs 也只有一筆 cart.add，沒有 0、負數或小數的紀錄。'), async ({ page, request }) => {
  await openDetail(page, 'lamp')
  for (const value of ['0', '-2', '', '1.5']) {
    await detailQty(page).fill(value)
    await page.getByRole('button', { name: '加入購物車' }).click()
    // aria-invalid is set together with the visible hint (after 加入購物車 or leaving the field)
    await expect(detailQty(page), `value "${value}"`).toHaveAttribute('aria-invalid', 'true')
    // short timeout: the toast hides itself after 3s, so a long wait would pass even if it showed
    await expect(toastItem(page)).toHaveCount(0, { timeout: 500 })
    await expect(badge(page)).toHaveText('0')
  }
  await snap(page, '無效數量標成 aria-invalid')
  await detailQty(page).fill('1')
  await expect(detailQty(page)).not.toHaveAttribute('aria-invalid', /.*/)
  await page.getByRole('button', { name: '加入購物車' }).click()
  await expect(badge(page)).toHaveText('1')

  const crumbs = await failPayment(page, request, 'Error: 付款失敗：金流回應 402（1 件，NT$ 1,290）')
  expect(crumbs.filter((b) => b.category === 'cart.add').map((b) => b.data?.qty)).toEqual([1])
  const adds = await waitForApi(
    request,
    '/api/logs',
    (all: StoredLog[]) => {
      const found = all.filter((l) => l.attributes.category === 'cart.add')
      return found.length ? found : undefined
    },
    'cart.add log never reached mock-sentry',
  )
  expect(adds.map((l) => l.attributes.qty)).toEqual([1])
  expect(adds.map((l) => l.message)).toEqual(['加入購物車：lamp'])
})

test('購物車頁數量清空或填小數保留原數量，0 或負數移除該列，合計不出現 NaN', about('正面：購物車頁把馬克杯數量改成 4，小計與合計跟著變並送出 cart.update。反面：清空或填 1.5 後輸入框換回 4、合計不變且不是 NaN，也不多送 cart.update；改成 -1 移除馬克杯、改成 0 移除檯燈，最後顯示空購物車。'), async ({ page, request }) => {
  await page.goto(STOREFRONT)
  await page.locator('[data-product="mug"]').getByRole('button', { name: '加入購物車' }).click()
  await page.locator('[data-product="lamp"]').getByRole('button', { name: '加入購物車' }).click()
  await page.getByRole('link', { name: /購物車/ }).click()
  const mug = page.getByLabel('陶瓷馬克杯 的數量')
  const total = page.locator('.total')
  await mug.fill('4')
  await mug.press('Tab')
  await expect(total).toHaveText('合計：NT$ 2,810')
  await expect(page.locator('tr[data-product="mug"] .price')).toHaveText('NT$ 1,520')
  for (const bad of ['', '1.5']) {
    await mug.fill(bad)
    await mug.press('Tab')
    await expect(mug, `after "${bad}"`).toHaveValue('4')
    await expect(total).toHaveText('合計：NT$ 2,810')
  }
  await expect(page.getByText('NaN')).toHaveCount(0)
  await snap(page, '空白與小數保留原數量')

  await mug.fill('-1')
  await mug.press('Tab')
  await expect(page.locator('tr[data-product="mug"]')).toHaveCount(0)
  await expect(total).toHaveText('合計：NT$ 1,290')
  const lamp = page.getByLabel('LED 檯燈 的數量')
  await lamp.fill('0')
  await lamp.press('Tab')
  await expect(page.getByText('購物車是空的。')).toBeVisible()
  await snap(page, '負數與 0 移除該列')

  const logs = await waitForApi(
    request,
    '/api/logs',
    (all: StoredLog[]) => (all.filter((l) => l.attributes.category === 'cart.remove').length >= 2 ? all : undefined),
    'cart.remove logs never reached mock-sentry',
  )
  const updates = logs.filter((l) => l.attributes.category === 'cart.update')
  expect(updates.map((l) => l.attributes.qty)).toEqual([4])
  expect(logs.filter((l) => l.attributes.category === 'cart.remove').map((l) => l.attributes.productId).sort()).toEqual(['lamp', 'mug'])
})
