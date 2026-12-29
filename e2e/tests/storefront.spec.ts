import { test, expect, type Page } from '@playwright/test'
import { MOCK_SENTRY_API, MOCK_SENTRY_UI, STOREFRONT } from '../urls'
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

test('加入購物車後出現提示；購物車表格有表頭、數量輸入框有名稱', about('在商品列表與詳情頁加入商品，確認底部出現「已加入購物車：商品 ×數量」提示（role=status）並自動消失；購物車表格有「商品、數量、小計」表頭，每列數量輸入框以商品名稱標示；按鈕與輸入框高度至少 44px，結帳頁的「模擬付款失敗」是外框樣式。'), async ({ page }) => {
  await page.goto(STOREFRONT)
  const toast = page.getByRole('status')
  await addToCart(page, 'mug')
  await expect(toast).toHaveText('已加入購物車：陶瓷馬克杯 ×1')
  await snap(page, '加入購物車提示')
  await expect(toast).toHaveText('', { timeout: 5_000 }) // disappears on its own

  await page.locator('[data-sentry-id="product-lamp"]').click()
  await expect(page).toHaveURL(/\/products\/lamp$/)
  await expect(page.getByRole('heading', { name: 'LED 檯燈' })).toBeVisible()
  await page.getByLabel('數量', { exact: true }).fill('2')
  await page.getByRole('button', { name: '加入購物車' }).click()
  await expect(toast).toHaveText('已加入購物車：LED 檯燈 ×2')
  await expect(badge(page)).toHaveText('3')

  await page.getByRole('link', { name: /購物車/ }).click()
  await expect(page.locator('table.cart thead th')).toHaveText(['商品', '數量', '小計', '操作'])
  await expect(page.getByRole('columnheader', { name: '小計' })).toBeVisible()
  await expect(page.getByRole('spinbutton', { name: '陶瓷馬克杯 的數量' })).toHaveValue('1')
  await expect(page.getByRole('spinbutton', { name: 'LED 檯燈 的數量' })).toHaveValue('2')
  // touch targets: inputs and buttons are at least 44px tall
  for (const target of [page.locator('tr[data-product="mug"] input.qty'), page.locator('tr[data-product="mug"]').getByRole('button', { name: '移除' })]) {
    expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  await snap(page, '購物車表頭')

  await page.getByRole('link', { name: '前往結帳' }).click()
  const danger = page.getByRole('button', { name: '模擬付款失敗' })
  // outline style: white background, red text, unlike the solid primary button
  await expect(danger).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(danger).toHaveCSS('color', 'rgb(185, 28, 28)')
  await expect(page.getByRole('button', { name: '送出訂單' })).toHaveCSS('background-color', 'rgb(15, 118, 110)')
  expect((await page.getByLabel('姓名').boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await snap(page, '結帳頁按鈕樣式')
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

test('模擬付款失敗：錯誤連同購物 breadcrumbs 送到 mock-sentry，並在事件頁顯示', about('加入兩件商品後在結帳頁按「模擬付款失敗」，確認表單上方出現付款失敗提示且購物車保留，mock-sentry 收到專案 2 的錯誤，breadcrumbs 含購物、換頁、點擊與 warning 等級的 checkout.submit，並在事件頁顯示。'), async ({ page, request }) => {
  await page.goto(STOREFRONT)
  await addToCart(page, 'mug')
  await addToCart(page, 'lamp')
  await page.getByRole('link', { name: /購物車/ }).click()
  await page.getByRole('link', { name: '前往結帳' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', { name: '模擬付款失敗' }).click()
  // the page now gives feedback above the form and keeps the cart
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('付款失敗')
  await expect(alert).toContainText('購物車內容已保留')
  await expect(page.locator('form.checkout')).toContainText('共 2 件，合計 NT$ 1,670')
  await expect(badge(page)).toHaveText('2')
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

test('購物車操作以 Sentry.logger 送出日誌', about('加入並移除商品後讓分頁進入隱藏狀態（visibilitychange）觸發 SDK 送出日誌，確認 mock-sentry 收到「加入購物車」「移出購物車」日誌，屬性含 category、productId 與數量。'), async ({ context, request }) => {
  const shop = await context.newPage()
  await shop.goto(STOREFRONT)
  await addToCart(shop, 'socks')
  await shop.getByRole('link', { name: /購物車/ }).click()
  await shop.getByRole('button', { name: '移除' }).click()
  await expect(shop.getByText('購物車是空的。')).toBeVisible()
  // logs are batched; the SDK flushes them when the page becomes hidden. Hide it while it stays open,
  // so the flush request can finish (closing right away sometimes killed the page before it was sent).
  await shop.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  })

  const logs = await waitForApi(
    request,
    '/api/logs',
    (all: StoredLog[]) =>
      all.some((l) => l.message === '加入購物車：socks') && all.some((l) => l.message === '移出購物車：socks') ? all : undefined,
    'storefront logs never reached mock-sentry',
  )
  await shop.close()
  expect(logs.find((l) => l.message === '加入購物車：socks')!.attributes).toMatchObject({
    category: 'cart.add',
    productId: 'socks',
    qty: 1,
  })
  expect(logs.find((l) => l.message === '移出購物車：socks')!.attributes).toMatchObject({ category: 'cart.remove' })
})

test('Session Replay 在 mock-sentry 播放器重建出 storefront 的商品名稱與金額（maskAllText: false）', about('加入 LED 檯燈與陶瓷馬克杯、在購物車修改數量後結帳並觸發「模擬付款失敗」，等 replay 片段涵蓋錯誤時間點後開啟 Issue 頁的 Session Replay 區段，從操作時間軸跳到「修改數量」確認播放器 iframe 內的購物車列顯示商品名稱與金額，再跳到錯誤確認結帳頁的合計金額；文字未被遮罩成 *（storefront 設了 maskAllText: false）。'), async ({ page, request }) => {
  await page.goto(STOREFRONT)
  await addToCart(page, 'lamp') // LED 檯燈 NT$ 1,290
  await addToCart(page, 'mug') // 陶瓷馬克杯 NT$ 380
  await page.getByRole('link', { name: /購物車/ }).click()
  const mug = page.locator('tr[data-product="mug"]')
  await mug.locator('input.qty').fill('2')
  await mug.locator('input.qty').press('Enter') // cart.update breadcrumb while the cart page is on screen
  await expect(page.locator('.total')).toHaveText('合計：NT$ 2,050')
  await page.getByRole('link', { name: '前往結帳' }).click()
  await page.getByRole('button', { name: '模擬付款失敗' }).click()
  // one more interaction after the error, so a later replay segment proves the recording covers it
  await page.getByLabel('姓名').fill('replay')

  const event = await waitForEvent(request, 'Error: 付款失敗：金流回應 402（3 件，NT$ 2,050）')
  expect(event.projectId).toBe('2')
  expect(event.replayId).toBeTruthy()
  const errorAt = Date.parse((await (await request.get(`${MOCK_SENTRY_API}/api/events/${event.id}`)).json()).timestamp)
  // segments upload on the SDK's own schedule (about every 5 s); wait until one reaches past the error
  await waitForApi(
    request,
    `/api/replays/${event.replayId}`,
    (r: { events?: { timestamp: number }[] }) => (r.events ?? []).some((e) => e.timestamp > errorAt),
    'replay segments never covered the payment failure',
    30_000,
  )

  await page.goto(`${MOCK_SENTRY_UI}/issues/${event.issueId}?event=${event.id}`)
  const section = page.locator('#replay')
  await section.scrollIntoViewIfNeeded()
  await expect(section.getByRole('button', { pressed: true })).toContainText(event.replayId!.slice(0, 8))
  const replayed = section.frameLocator('[data-testid="replay-player"] iframe')

  // the moment the quantity was changed: rrweb has rebuilt the cart page with real text
  await section.locator('.steps').getByRole('button', { name: /修改數量：mug/ }).click()
  const lampRow = replayed.locator('tr[data-product="lamp"]')
  await expect(lampRow).toContainText('LED 檯燈')
  await expect(lampRow).toContainText('NT$ 1,290')
  await expect(replayed.locator('tr[data-product="mug"]')).toContainText('陶瓷馬克杯')
  await snap(page, 'Replay 播放：購物車頁')

  // the error itself: the checkout page with its total
  await section.locator('.steps').locator('button.steps__row--error').click()
  await expect(replayed.getByRole('heading', { name: '結帳' })).toBeAttached()
  await expect(replayed.locator('form.checkout')).toContainText('合計 NT$ 2,050')
  await expect(replayed.locator('form.checkout')).not.toContainText('***')
  await snap(page, 'Replay 播放：結帳頁錯誤時間點')
})
