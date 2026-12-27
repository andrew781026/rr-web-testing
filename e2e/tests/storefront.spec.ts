import { test, expect, type Page } from '@playwright/test'
import { MOCK_SENTRY_UI, STOREFRONT } from '../urls'
import { about, clearEvents, getBreadcrumbs, snap, waitForApi, waitForEvent } from './helpers'

interface StoredLog {
  level: string
  message: string
  attributes: Record<string, unknown>
}

test.beforeEach(async ({ request }) => {
  await clearEvents(request)
})

/** Adds a product from the list page by its id (`data-product`). */
async function addToCart(page: Page, productId: string) {
  await page.locator(`[data-product="${productId}"]`).getByRole('button', { name: '加入購物車' }).click()
}

const badge = (page: Page) => page.locator('.cart-link .badge')

test('加入購物車、修改數量與移除，數量與合計會跟著更新', about('從商品列表加入商品，在購物車修改數量、移除商品，確認購物車數字與合計金額每一步都正確。'), async ({ page }) => {
  await page.goto(STOREFRONT)
  await expect(page.getByRole('heading', { name: '所有商品' })).toBeVisible()
  await addToCart(page, 'mug') // NT$ 380
  await addToCart(page, 'mug')
  await addToCart(page, 'lamp') // NT$ 1,290
  await expect(badge(page)).toHaveText('3')

  await page.getByRole('link', { name: /購物車/ }).click()
  await expect(page).toHaveURL(/\/cart$/)
  await expect(page.locator('.total')).toHaveText('合計：NT$ 2,050')
  await snap(page, '購物車')

  const mug = page.locator('tr[data-product="mug"]')
  await mug.locator('input.qty').fill('5')
  await mug.locator('input.qty').press('Enter') // `change` fires on commit
  await expect(page.locator('.total')).toHaveText('合計：NT$ 3,190')
  await expect(badge(page)).toHaveText('6')

  await page.locator('tr[data-product="lamp"]').getByRole('button', { name: '移除' }).click()
  await expect(page.locator('tr[data-product="lamp"]')).toHaveCount(0)
  await expect(page.locator('.total')).toHaveText('合計：NT$ 1,900')
})

test('商品詳情頁可指定數量加入購物車', about('從商品卡片進入詳情頁，指定數量 2 加入購物車；並確認不存在的商品網址顯示「找不到這個商品」。'), async ({ page }) => {
  await page.goto(STOREFRONT)
  await page.locator('[data-sentry-id="product-headphones"]').click()
  await expect(page).toHaveURL(/\/products\/headphones$/)
  await expect(page.getByRole('heading', { name: '無線耳機' })).toBeVisible()
  await page.locator('[data-sentry-id="detail-qty"]').fill('2')
  await page.getByRole('button', { name: '加入購物車' }).click()
  await expect(badge(page)).toHaveText('2')

  await page.goto(`${STOREFRONT}/products/no-such-item`)
  await expect(page.getByText('找不到這個商品。')).toBeVisible()
})

test('送出訂單後清空購物車，mock-sentry 收到訂單訊息（專案 2）', about('加入商品、填寫結帳資料送出訂單，確認畫面顯示訂單編號、購物車清空，mock-sentry 收到專案 2 的「訂單成立」訊息與 cart.add、checkout.submit breadcrumbs。'), async ({ page, request }) => {
  await page.goto(STOREFRONT)
  await addToCart(page, 'tee')
  await page.getByRole('link', { name: /購物車/ }).click()
  await page.getByRole('link', { name: '前往結帳' }).click()
  await page.getByLabel('姓名').fill('測試用戶')
  await page.getByLabel('Email').fill('test@example.com')
  await page.getByRole('button', { name: '送出訂單' }).click()

  await expect(page.getByText(/感謝您的訂購！訂單編號 ORD-/)).toBeVisible()
  await snap(page, '訂單完成')
  await expect(badge(page)).toHaveText('0')

  const event = await waitForEvent(request, /^訂單成立 ORD-\w+（1 件，NT\$ 590）$/)
  expect(event.level).toBe('info')
  expect(event.projectId).toBe('2')
  const crumbs = await getBreadcrumbs(request, event.id)
  expect(crumbs).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ category: 'cart.add', message: '加入購物車：tee' }),
      expect.objectContaining({ category: 'checkout.submit', message: '送出訂單' }),
    ]),
  )
})

test('模擬付款失敗：錯誤連同購物 breadcrumbs 送到 mock-sentry，並在事件頁顯示', about('加入兩件商品後在結帳頁按「模擬付款失敗」，確認 mock-sentry 收到專案 2 的錯誤，breadcrumbs 含購物、換頁、點擊與 warning 等級的 checkout.submit，並在事件頁顯示。'), async ({ page, request }) => {
  await page.goto(STOREFRONT)
  await addToCart(page, 'mug')
  await addToCart(page, 'lamp')
  await page.getByRole('link', { name: /購物車/ }).click()
  await page.getByRole('link', { name: '前往結帳' }).click()
  await page.getByRole('button', { name: '模擬付款失敗' }).click()
  await snap(page, '按下模擬付款失敗')

  const event = await waitForEvent(request, 'Error: 付款失敗：金流回應 402（2 件，NT$ 1,670）')
  expect(event.level).toBe('error')
  expect(event.projectId).toBe('2')
  const crumbs = await getBreadcrumbs(request, event.id)
  const categories = crumbs.map((c) => c.category)
  expect(categories).toEqual(expect.arrayContaining(['cart.add', 'navigation', 'ui.click', 'checkout.submit']))
  expect(crumbs.find((c) => c.category === 'checkout.submit')?.level).toBe('warning')

  await page.goto(`${MOCK_SENTRY_UI}/events/${event.id}`)
  await expect(page.getByRole('heading', { level: 1, name: /付款失敗/ })).toBeVisible()
  const rows = page.getByTestId('breadcrumbs').getByRole('listitem')
  await expect(rows.filter({ hasText: /ui\.click.*點擊 add-to-cart/ }).first()).toBeVisible()
  await expect(rows.filter({ hasText: /ui\.click.*點擊 simulate-payment-failure/ })).toBeVisible()
  // the checkout warning is highlighted in the timeline
  await expect(rows.filter({ hasText: /checkout\.submit.*模擬付款失敗/ })).toHaveClass(/timeline__row--warning/)
})

test('購物車操作以 Sentry.logger 送出日誌', about('加入並移除商品後關閉分頁讓日誌送出，確認 mock-sentry 收到「加入購物車」「移出購物車」日誌，屬性含 category、productId 與數量。'), async ({ context, request }) => {
  const shop = await context.newPage()
  await shop.goto(STOREFRONT)
  await addToCart(shop, 'socks')
  await shop.getByRole('link', { name: /購物車/ }).click()
  await shop.getByRole('button', { name: '移除' }).click()
  // logs are batched; hiding the page flushes them
  await shop.close({ runBeforeUnload: true })

  const logs = await waitForApi(
    request,
    '/api/logs',
    (all: StoredLog[]) =>
      all.some((l) => l.message === '加入購物車：socks') && all.some((l) => l.message === '移出購物車：socks') ? all : undefined,
    'storefront logs never reached mock-sentry',
  )
  expect(logs.find((l) => l.message === '加入購物車：socks')!.attributes).toMatchObject({
    category: 'cart.add',
    productId: 'socks',
    qty: 1,
  })
  expect(logs.find((l) => l.message === '移出購物車：socks')!.attributes).toMatchObject({ category: 'cart.remove' })
})
