import { test, expect, type Page } from '@playwright/test'
import { HUARONGDAO, MOCK_SENTRY_UI, STOREFRONT } from '../urls'
import { about, clearEvents, snap, waitForApi, waitForEvent } from './helpers'

test.beforeEach(async ({ request }) => {
  await clearEvents(request)
})

/** One huarongdao error (project 1) and one storefront error (project 2). */
async function sendErrorsFromBothProjects(page: Page) {
  await page.goto(HUARONGDAO)
  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  // the cart lives in memory, so navigate through the SPA rather than loading /checkout directly
  await page.goto(STOREFRONT)
  await page.locator('[data-product="mug"]').getByRole('button', { name: '加入購物車' }).click()
  await page.getByRole('link', { name: /購物車/ }).click()
  await page.getByRole('link', { name: '前往結帳' }).click()
  await page.getByRole('button', { name: '模擬付款失敗' }).click()
}

test('儀表板顯示統計數字與最常發生的 Issues，可點進 issue 詳情', about('送出兩次同類錯誤與一筆狀態回報，確認儀表板的事件、Issues、錯誤統計，並從「最常發生的 Issues」點進 Issue 詳情，看到發生次數與 2 筆事件。'), async ({ page, request }) => {
  await page.goto(HUARONGDAO)
  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  await page.locator('[data-piece="soldier3"]').click() // change the step count so Dedupe keeps the second error
  await page.keyboard.press('ArrowRight')
  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  await page.getByRole('button', { name: '回報目前狀態' }).click()
  const issue = await waitForApi(
    request,
    '/api/issues',
    (issues: { id: string; title: string; count: number }[]) =>
      issues.find((i) => /華容道測試錯誤/.test(i.title) && i.count === 2),
    'the two test errors never merged into one issue',
  )
  await waitForEvent(request, '華容道目前狀態回報')

  await page.goto(MOCK_SENTRY_UI)
  await expect(page.getByRole('heading', { name: '儀表板' })).toBeVisible()
  const tile = (label: string) => page.locator('.tile').filter({ has: page.locator('.tile__label', { hasText: label }) })
  await expect(tile('事件').locator('.tile__value')).toHaveText('3')
  await expect(tile('Issues').locator('.tile__value')).toHaveText('2')
  await expect(tile('錯誤').locator('.tile__value')).toHaveText('2')
  await expect(page.getByRole('img', { name: '近 30 分鐘每分鐘事件數' })).toBeVisible()

  const top = page.locator('section', { has: page.getByRole('heading', { name: '最常發生的 Issues' }) })
  const row = top.getByRole('row', { name: /華容道測試錯誤/ })
  await expect(row.getByRole('cell').nth(2)).toHaveText('2')
  await snap(page, '儀表板')
  await row.getByRole('link').click()

  await expect(page).toHaveURL(new RegExp(`/issues/${issue.id}$`))
  await expect(page.getByRole('heading', { name: /華容道測試錯誤/ })).toBeVisible()
  await expect(page.locator('dl.meta')).toContainText('發生次數2')
  await expect(page.getByRole('heading', { name: '事件（2）' })).toBeVisible()
  await expect(page.locator('table.data-table tbody tr')).toHaveCount(2)
  await snap(page, 'Issue 詳情')

  await page.getByRole('link', { name: '← 返回 Issues' }).click()
  await expect(page).toHaveURL(/\/issues$/)
})

test('專案篩選可區分華容道（專案 1）與 storefront（專案 2）的事件', about('華容道與 storefront 各送出一筆錯誤，確認事件列表的「專案」篩選能分別只顯示專案 1 或專案 2 的事件。'), async ({ page, request }) => {
  await sendErrorsFromBothProjects(page)
  await waitForEvent(request, /華容道測試錯誤/)
  await waitForEvent(request, /付款失敗/)

  await page.goto(`${MOCK_SENTRY_UI}/events`)
  const rows = page.locator('table.data-table tbody tr')
  await expect(rows).toHaveCount(2)
  await page.getByLabel('專案').selectOption('2')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('付款失敗')
  await snap(page, '篩選專案 2')
  await page.getByLabel('專案').selectOption('1')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('華容道測試錯誤')
  await page.getByLabel('專案').selectOption('')
  await expect(rows).toHaveCount(2)
})

test('Replays 列表顯示收到的 replay，並可進入播放頁', about('在 storefront 觸發付款失敗並等 replay 上傳，確認 Session Replays 列表出現該 replay，按「▶ 播放」進入播放器頁面。'), async ({ page, request }) => {
  await page.goto(STOREFRONT)
  await page.locator('[data-product="mug"]').getByRole('button', { name: '加入購物車' }).click()
  await page.getByRole('link', { name: /購物車/ }).click()
  await page.getByRole('link', { name: '前往結帳' }).click()
  await page.getByRole('button', { name: '模擬付款失敗' }).click()
  const event = await waitForEvent(request, /付款失敗/)
  expect(event.replayId).toBeTruthy()
  // replay segments upload on the SDK's own schedule (about every 5 s)
  await waitForApi(
    request,
    '/api/replays',
    (replays: { id: string }[]) => replays.find((r) => r.id === event.replayId),
    'replay never reached mock-sentry',
  )

  await page.goto(`${MOCK_SENTRY_UI}/replays`)
  await expect(page.getByRole('heading', { name: 'Session Replays' })).toBeVisible()
  const row = page.locator('table.data-table tbody tr').first()
  await expect(row).toBeVisible()
  await snap(page, 'Replays 列表')
  await row.getByRole('link', { name: '▶ 播放' }).click()
  await expect(page).toHaveURL(new RegExp(`/replays/${event.replayId}$`))
  await expect(page.getByTestId('replay-player')).toBeVisible()
})

test('事件頁的「清除全部」會清空事件，儀表板也歸零', about('送出一筆事件後在事件頁按「清除全部」，確認列表顯示「尚未收到任何事件」、按鈕變為停用，API 與儀表板也清空。'), async ({ page, request }) => {
  await page.goto(HUARONGDAO)
  await page.getByRole('button', { name: '回報目前狀態' }).click()
  await waitForEvent(request, '華容道目前狀態回報')

  await page.goto(`${MOCK_SENTRY_UI}/events`)
  const clear = page.getByRole('button', { name: '清除全部' })
  await expect(clear).toBeEnabled()
  await clear.click()
  await expect(page.getByText('尚未收到任何事件。')).toBeVisible()
  await expect(clear).toBeDisabled()

  const events: unknown[] = await (await request.get(`${MOCK_SENTRY_UI}/api/events`)).json()
  expect(events).toHaveLength(0)
  await page.goto(MOCK_SENTRY_UI)
  await expect(page.getByText('尚無 issue。')).toBeVisible()
})
