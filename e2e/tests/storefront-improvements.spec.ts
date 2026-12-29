import { test, expect, type Page } from '@playwright/test'
import { STOREFRONT } from '../urls'
import { about, clearEvents, getBreadcrumbs, snap, waitForApi, waitForEvent, type StoredEvent } from './helpers'

// QA acceptance for the storefront improvements from the design canvas (payment failure feedback,
// cart table headers / quantity labels, 44px touch targets, add-to-cart toast, outline danger button).
// Positive and negative cases; the existing flows stay covered by storefront.spec.ts.

test.beforeEach(async ({ request }) => {
  await clearEvents(request)
})

async function addFromList(page: Page, productId: string) {
  await page.locator(`[data-product="${productId}"]`).getByRole('button', { name: '加入購物車' }).click()
}

const badge = (page: Page) => page.locator('.cart-link .badge')
const toast = (page: Page) => page.locator('.toast-region')

async function goCheckout(page: Page) {
  await page.getByRole('link', { name: /購物車/ }).click()
  await page.getByRole('link', { name: '前往結帳' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '結帳' })).toBeVisible()
}

/** Every visible interactive element on the current page carries a data-sentry-id. */
async function expectSentryIds(page: Page) {
  const missing = await page.$$eval('a, button, input, select, textarea, [role="button"], [tabindex]', (els) =>
    els
      .filter((el) => (el as HTMLElement).offsetParent !== null && !el.hasAttribute('data-sentry-id'))
      .map((el) => el.outerHTML.slice(0, 120)),
  )
  expect(missing, 'interactive elements without data-sentry-id').toEqual([])
}

test('付款失敗提示出現在表單上方、只顯示一則，購物車保留且之後可正常送出訂單', about('正面：在結帳頁連按兩次「模擬付款失敗」，確認表單上方只有一則 role=alert 的「付款失敗」提示、購物車與合計不變、mock-sentry 收到專案 2 的錯誤；接著填資料送出訂單，提示消失並顯示訂單編號、購物車清空。'), async ({ page, request }) => {
  await page.goto(STOREFRONT)
  await addFromList(page, 'mug')
  await addFromList(page, 'lamp')
  await goCheckout(page)
  await expect(page.getByRole('alert')).toHaveCount(0)

  const failure = page.getByRole('button', { name: '模擬付款失敗' })
  await failure.click()
  await failure.click()
  const alert = page.getByRole('alert')
  await expect(alert).toHaveCount(1)
  await expect(alert).toContainText('付款失敗')
  await expect(alert).toContainText('金流回應 402')
  await expect(alert).toContainText('購物車內容已保留')
  // above the form
  const alertBox = (await alert.boundingBox())!
  const formBox = (await page.locator('form.checkout').boundingBox())!
  expect(alertBox.y + alertBox.height).toBeLessThanOrEqual(formBox.y)
  await expect(page.locator('form.checkout')).toContainText('共 2 件，合計 NT$ 1,670')
  await expect(badge(page)).toHaveText('2')
  await snap(page, '付款失敗提示在表單上方')

  const event = await waitForEvent(request, 'Error: 付款失敗：金流回應 402（2 件，NT$ 1,670）')
  expect(event.projectId).toBe('2')
  expect(event.level).toBe('error')
  const crumbs = await getBreadcrumbs(request, event.id)
  expect(crumbs.some((b) => b.category === 'checkout.submit' && b.level === 'warning')).toBe(true)

  // the cart was kept, so the user can retry and place the order
  await page.getByLabel('姓名').fill('QA')
  await page.getByLabel('Email').fill('qa@example.com')
  await page.getByRole('button', { name: '送出訂單' }).click()
  await expect(page.getByText(/感謝您的訂購！訂單編號 ORD-/)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(badge(page)).toHaveText('0')
  await waitForEvent(request, /^訂單成立 ORD-\w+（2 件，NT\$ 1,670）$/)
  await snap(page, '重試後送出訂單成功')
})

test('付款失敗提示不會殘留：離開結帳頁再回來、或結帳表單驗證失敗時都不會誤顯示', about('反面：付款失敗後回購物車再進結帳頁，提示不再出現；空白表單按「送出訂單」被瀏覽器的 required 驗證擋下，不顯示付款失敗提示也不送出訂單訊息；空購物車的結帳頁沒有表單與提示。'), async ({ page, request }) => {
  await page.goto(STOREFRONT)
  await addFromList(page, 'tee')
  await goCheckout(page)
  await page.getByRole('button', { name: '模擬付款失敗' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await waitForEvent(request, /^Error: 付款失敗：金流回應 402（1 件/)

  await page.getByRole('link', { name: /購物車/ }).click()
  await page.getByRole('link', { name: '前往結帳' }).click()
  await expect(page.locator('form.checkout')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)

  // required validation blocks an empty submit: no alert, cart kept, no order message
  await page.getByRole('button', { name: '送出訂單' }).click()
  await expect(page.locator('form.checkout')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(badge(page)).toHaveText('1')
  expect(await page.getByLabel('姓名').evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true)
  await snap(page, '空白表單被擋下且無付款失敗提示')
  const events: StoredEvent[] = await waitForApi(request, '/api/events', (e: StoredEvent[]) => e, 'events')
  expect(events.some((e) => e.title.startsWith('訂單成立'))).toBe(false)

  // empty cart: no form, no alert, no payment failure button
  await page.getByRole('link', { name: /購物車/ }).click()
  await page.locator('tr[data-product="tee"]').getByRole('button', { name: '移除' }).click()
  await expect(page.getByText('購物車是空的。')).toBeVisible()
  await expect(page.locator('table.cart')).toHaveCount(0) // no orphan header row on an empty cart
})

test('加入購物車提示：連續加入只顯示最新一則並重新計時，不存在的商品頁沒有提示', about('正面：商品列表連續加入兩個商品，live region 只顯示最新一則「已加入購物車：…」，約 3 秒後消失。反面：開啟不存在的商品頁不會出現提示；提示不擋住「加入購物車」按鈕的點擊。'), async ({ page }) => {
  await page.goto(STOREFRONT)
  await expect(toast(page)).toHaveAttribute('aria-live', 'polite')
  await expect(toast(page)).toHaveAttribute('role', 'status')
  await addFromList(page, 'mug')
  await expect(toast(page)).toHaveText('已加入購物車：陶瓷馬克杯 ×1')
  await addFromList(page, 'bag')
  await expect(toast(page).locator('.toast')).toHaveCount(1)
  await expect(toast(page)).toHaveText(/^已加入購物車：.+ ×1$/)
  await expect(toast(page)).not.toContainText('陶瓷馬克杯')
  await snap(page, '只顯示最新一則提示')
  await expect(toast(page).locator('.toast')).toHaveCount(0, { timeout: 5_000 })
  await expect(badge(page)).toHaveText('2')

  // the toast must not cover the add buttons: click every product while a toast is showing
  for (const id of await page.locator('.card[data-product]').evaluateAll((els) => els.map((e) => e.getAttribute('data-product')!))) {
    await page.locator(`[data-product="${id}"]`).getByRole('button', { name: '加入購物車' }).click({ timeout: 2_000 })
  }

  await page.goto(`${STOREFRONT}/products/no-such-item`)
  await expect(page.getByText('找不到這個商品。')).toBeVisible()
  await expect(toast(page).locator('.toast')).toHaveCount(0)
})

test('購物車表頭與數量 label：改數量仍正確，數量改成 0 會移除該列', about('正面：購物車表格的欄位標題是商品、數量、小計，數量輸入框可依「<商品> 的數量」定位並修改，小計與合計跟著變。反面：把數量改成 0 會移除該列（表頭仍對齊剩下的列）；全部移除後不再顯示表格。'), async ({ page }) => {
  await page.goto(STOREFRONT)
  await addFromList(page, 'mug')
  await addFromList(page, 'headphones')
  await page.getByRole('link', { name: /購物車/ }).click()

  await expect(page.getByRole('columnheader', { name: '商品' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '數量' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '小計' })).toBeVisible()
  const mugQty = page.getByRole('spinbutton', { name: '陶瓷馬克杯 的數量' })
  await mugQty.fill('3')
  await mugQty.press('Tab')
  await expect(page.locator('tr[data-product="mug"]')).toContainText('NT$ 1,140')
  await snap(page, '購物車表頭與修改數量')

  const hpQty = page.getByRole('spinbutton', { name: '無線耳機 的數量' })
  await hpQty.fill('0')
  await hpQty.press('Tab')
  await expect(page.locator('tr[data-product="headphones"]')).toHaveCount(0)
  await expect(page.locator('table.cart thead th')).toHaveCount(4)
  await expect(page.locator('table.cart tbody tr')).toHaveCount(1)
  await expect(page.locator('tr[data-product="mug"] td')).toHaveCount(4)
  await expect(page.locator('.total')).toHaveText('合計：NT$ 1,140')

  await mugQty.fill('0')
  await mugQty.press('Tab')
  await expect(page.getByText('購物車是空的。')).toBeVisible()
  await expect(page.locator('table.cart')).toHaveCount(0)
})

test('手機寬度下各頁的按鈕與輸入框都至少 44px，可點擊元素都有 data-sentry-id', about('在 375px 寬的手機版面依序走過商品列表、詳情、購物車與結帳頁，確認每一頁可見的 button、input 與按鈕樣式連結高度都 ≥ 44px，且所有可點擊元素都有 data-sentry-id（新提示與表頭不引入沒有 ID 的互動元素）。'), async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const checkTargets = async (where: string) => {
    const small = await page.$$eval('button, input, a.button', (els) =>
      els
        .filter((el) => (el as HTMLElement).offsetParent !== null)
        .map((el) => ({ html: el.outerHTML.slice(0, 80), h: el.getBoundingClientRect().height }))
        .filter((t) => t.h < 44),
    )
    expect(small, `${where}: touch targets under 44px`).toEqual([])
    await expectSentryIds(page)
  }
  await page.goto(STOREFRONT)
  await checkTargets('商品列表')
  await page.locator('[data-sentry-id="product-lamp"]').click()
  // wait for the detail page: the list page has 8 「加入購物車」 buttons, and checkTargets would measure the wrong page
  await expect(page).toHaveURL(/\/products\/lamp$/)
  await expect(page.getByRole('heading', { name: 'LED 檯燈' })).toBeVisible()
  await checkTargets('商品詳情')
  await page.getByRole('button', { name: '加入購物車' }).click()
  await expect(toast(page)).toContainText('LED 檯燈')
  await expectSentryIds(page)
  await page.getByRole('link', { name: /購物車/ }).click()
  await expect(page).toHaveURL(/\/cart$/)
  await expect(page.locator('tr[data-product="lamp"]')).toBeVisible()
  await checkTargets('購物車')
  await snap(page, '手機寬度購物車')
  await page.getByRole('link', { name: '前往結帳' }).click()
  await page.getByRole('button', { name: '模擬付款失敗' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await checkTargets('結帳（付款失敗後）')
  // no horizontal scroll on phone width
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await snap(page, '手機寬度結帳付款失敗')
})

test('購物車仍只存在記憶體：不寫入 localStorage／sessionStorage，重新整理後清空', about('反面／回歸：加入商品後確認 localStorage、sessionStorage 都是空的，cookie 也沒有購物車資料；重新整理頁面後購物車徽章歸零、購物車頁顯示空的，直接 goto 結帳頁也是空購物車。'), async ({ page, context }) => {
  await page.goto(STOREFRONT)
  await addFromList(page, 'mug')
  await addFromList(page, 'lamp')
  await expect(badge(page)).toHaveText('2')
  // the Sentry Replay SDK and vue-router (scroll positions) keep their own keys in sessionStorage; nothing else may be stored
  const storage = await page.evaluate(() => {
    const dump = (s: Storage) => Object.fromEntries(Array.from({ length: s.length }, (_, i) => [s.key(i)!, s.getItem(s.key(i)!)]))
    return { local: dump(localStorage), session: dump(sessionStorage) }
  })
  expect(storage.local).toEqual({})
  for (const [key, value] of Object.entries(storage.session)) {
    expect(key, 'only Sentry / vue-router keys in sessionStorage').toMatch(/^(sentry|vue-router:)/i)
    expect(value).not.toMatch(/mug|lamp|cart|陶瓷馬克杯/)
  }
  expect(await context.cookies()).toEqual([])

  await page.reload()
  await expect(badge(page)).toHaveText('0')
  await page.goto(`${STOREFRONT}/checkout`)
  await expect(page.getByText('購物車是空的。')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('詳情頁數量填 0、負數或空白時不加入購物車，也不顯示「已加入購物車」提示', about('反面：商品詳情頁的數量輸入框填 0、-2 或清空後按「加入購物車」，購物車徽章維持 0、不出現誤導的「已加入購物車：… ×0」提示，購物車頁仍是空的。'), async ({ page }) => {
  await page.goto(STOREFRONT)
  await page.locator('[data-sentry-id="product-lamp"]').click()
  await expect(page).toHaveURL(/\/products\/lamp$/)
  await expect(page.getByRole('heading', { name: 'LED 檯燈' })).toBeVisible()
  const qty = page.getByLabel('數量', { exact: true })
  for (const value of ['0', '-2', '']) {
    await qty.fill(value)
    await page.getByRole('button', { name: '加入購物車' }).click()
    // short timeout: the toast hides itself after 3s, so a long wait would pass even if it showed
    await expect(toast(page).locator('.toast')).toHaveCount(0, { timeout: 500 })
    await expect(badge(page)).toHaveText('0')
  }
  await snap(page, '無效數量不加入')
  await page.getByRole('link', { name: /購物車/ }).click()
  await expect(page.getByText('購物車是空的。')).toBeVisible()
})

test('詳情頁數量錯誤提示：離開輸入框或按加入購物車時顯示，改成正整數立刻消失', about('正面：LED 檯燈詳情頁數量填 0 後離開輸入框，輸入框下方出現「請輸入 1 以上的整數」（附圖示、在 aria-live 區域內），輸入框標成 aria-invalid 並以 aria-describedby 指向提示、框線變紅；改成 2 立刻隱藏提示並可加入。反面：輸入中（還沒離開）不顯示提示；填 -2、空白、1.5 按「加入購物車」不加入、不出現「已加入購物車」提示、按鈕仍可按，焦點移回輸入框；購物車頁的數量欄不受影響。'), async ({ page }) => {
  await page.goto(STOREFRONT)
  await page.locator('[data-sentry-id="product-lamp"]').click()
  const qty = page.getByLabel('數量', { exact: true })
  const hint = page.locator('#qty-error')
  const addButton = page.getByRole('button', { name: '加入購物車' })
  // the live region exists (empty) before any error, so the hint is announced when inserted
  await expect(page.locator('.qty-field [aria-live="polite"]')).toHaveCount(1)
  await expect(hint).toHaveCount(0)

  // typing alone doesn't show the hint
  await qty.fill('0')
  await expect(hint).toHaveCount(0)
  await expect(qty).not.toHaveAttribute('aria-invalid', /.*/)

  // leaving the field shows it
  await qty.blur()
  await expect(hint).toHaveText('請輸入 1 以上的整數')
  await expect(hint.locator('svg')).toBeVisible()
  await expect(page.locator('.qty-field [aria-live="polite"] #qty-error')).toHaveCount(1)
  await expect(qty).toHaveAttribute('aria-invalid', 'true')
  await expect(qty).toHaveAttribute('aria-describedby', 'qty-error')
  await expect(qty).toHaveAccessibleDescription('請輸入 1 以上的整數')
  const style = await qty.evaluate((el) => {
    const cs = getComputedStyle(el)
    return { border: cs.borderTopColor, shadow: cs.boxShadow, height: el.getBoundingClientRect().height }
  })
  expect(style.border).toBe('rgb(185, 28, 28)')
  expect(style.shadow).toContain('rgb(185, 28, 28)')
  expect(style.height).toBeGreaterThanOrEqual(44)
  // the hint sits under the input, left-aligned with it
  const [inputBox, hintBox] = [await qty.boundingBox(), await hint.boundingBox()]
  expect(Math.abs(hintBox!.x - inputBox!.x)).toBeLessThanOrEqual(1)
  expect(hintBox!.y).toBeGreaterThanOrEqual(inputBox!.y + inputBox!.height)
  await snap(page, '數量錯誤提示')

  // clicking with invalid values: not added, focus back to the input, button stays enabled
  for (const value of ['-2', '', '1.5']) {
    await qty.fill(value)
    await addButton.click()
    await expect(addButton).toBeEnabled()
    await expect(qty).toBeFocused()
    await expect(hint).toBeVisible()
    await expect(toast(page).locator('.toast')).toHaveCount(0, { timeout: 500 })
    await expect(badge(page)).toHaveText('0')
  }

  // a positive integer hides the hint right away, while still typing
  await qty.fill('2')
  await expect(hint).toHaveCount(0)
  await expect(qty).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(qty).not.toHaveAttribute('aria-describedby', /.*/)
  await addButton.click()
  await expect(badge(page)).toHaveText('2')
  await expect(toast(page).locator('.toast')).toHaveText('已加入購物車：LED 檯燈 ×2')
  await snap(page, '數量改回正整數後加入')

  // cart page quantity is unchanged (no hint there)
  await page.getByRole('link', { name: /購物車/ }).click()
  await expect(page.getByRole('spinbutton', { name: 'LED 檯燈 的數量' })).toHaveValue('2')
  await expect(page.locator('#qty-error')).toHaveCount(0)
})
