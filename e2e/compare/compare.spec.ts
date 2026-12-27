import { test, type Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { HUARONGDAO, MOCK_SENTRY_UI, STOREFRONT } from '../urls'
import { clearEvents, waitForApi, waitForEvent } from '../tests/helpers'

const LABEL = process.env.COMPARE_LABEL || 'after'
const OUT = fileURLToPath(new URL(`./shots/${LABEL}/`, import.meta.url))
const piece = (page: Page, id: string) => page.locator(`[data-piece="${id}"]`)

/** Lets the page settle (live updates, fonts, the replay player) before a full-page screenshot. */
async function shot(page: Page, name: string) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${OUT}${name}.png`, fullPage: true })
}

test('擷取 mock-sentry 各頁截圖供改版前後比對', async ({ context, request }) => {
  await clearEvents(request)

  // The same data every run: two grouped test errors with a replay, a state report, a blocked move,
  // and a storefront payment failure (project 2).
  const game = await context.newPage()
  await game.goto(HUARONGDAO)
  await piece(game, 'soldier3').click()
  await game.keyboard.press('ArrowRight')
  await piece(game, 'guanyu').click()
  await game.keyboard.press('ArrowDown') // blocked: a warning
  await game.getByRole('button', { name: '回報目前狀態' }).click()
  await game.getByRole('button', { name: '送出測試錯誤' }).click()
  await piece(game, 'soldier4').click()
  await game.keyboard.press('ArrowLeft')
  await game.waitForTimeout(400)
  await game.getByRole('button', { name: '送出測試錯誤' }).click()
  const event = await waitForEvent(request, /華容道測試錯誤（第 2 步）/)
  await waitForApi(request, '/api/replays', (r: { id: string }[]) => r.some((x) => x.id === event.replayId), 'no replay')
  await game.close({ runBeforeUnload: true }) // flushes logs and Web Vitals

  const shop = await context.newPage()
  await shop.goto(STOREFRONT)
  await shop.locator('[data-product="mug"]').getByRole('button', { name: '加入購物車' }).click()
  await shop.getByRole('link', { name: /購物車/ }).click()
  await shop.getByRole('link', { name: '前往結帳' }).click()
  await shop.getByRole('button', { name: '模擬付款失敗' }).click()
  await waitForEvent(request, /付款失敗/)
  await shop.close({ runBeforeUnload: true })
  await waitForApi(request, '/api/logs', (l: unknown[]) => l.length > 0, 'no logs')

  const page = await context.newPage()
  await page.goto(MOCK_SENTRY_UI)
  await shot(page, '01-dashboard')
  await page.goto(`${MOCK_SENTRY_UI}/issues`)
  await shot(page, '02-issues')
  await page.goto(`${MOCK_SENTRY_UI}/issues/${event.issueId}`)
  await shot(page, '03-issue')
  await page.goto(`${MOCK_SENTRY_UI}/events/${event.id}`)
  await shot(page, '04-event')
  await page.goto(`${MOCK_SENTRY_UI}/replays/${event.replayId}`)
  await shot(page, '05-replay')
  await page.goto(`${MOCK_SENTRY_UI}/events`)
  await shot(page, '06-events')
  await page.goto(`${MOCK_SENTRY_UI}/logs`)
  await shot(page, '07-logs')
})
