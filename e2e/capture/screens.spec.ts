import { test, expect, type Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { HUARONGDAO, MOCK_SENTRY_UI } from '../urls'
import { clearEvents, waitForApi, waitForEvent } from '../tests/helpers'

const OUT = fileURLToPath(new URL('../../remotion/public/screens/', import.meta.url))
const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}${name}.png` })
const piece = (page: Page, id: string) => page.locator(`[data-piece="${id}"]`)

test('擷取 remotion 影片用的截圖', async ({ context, request }) => {
  await clearEvents(request)

  // Play a little, report state, then throw the test error twice so they group into one issue.
  const game = await context.newPage()
  await game.goto(HUARONGDAO)
  await piece(game, 'soldier3').click()
  await game.keyboard.press('ArrowRight')
  await piece(game, 'guanyu').click()
  await game.keyboard.press('ArrowDown') // blocked: a warning breadcrumb
  await game.getByRole('button', { name: '回報目前狀態' }).click()
  await game.getByRole('button', { name: '送出測試錯誤' }).click()
  await piece(game, 'soldier4').click()
  await game.keyboard.press('ArrowLeft')
  await game.waitForTimeout(400)
  await game.getByRole('button', { name: '送出測試錯誤' }).click()
  await shot(game, 'game-played')

  const event = await waitForEvent(request, /華容道測試錯誤（第 2 步）/)
  await waitForApi(request, '/api/replays', (r: { id: string }[]) => r.some((x) => x.id === event.replayId), 'no replay')
  await game.close({ runBeforeUnload: true }) // flushes LCP/CLS/INP
  await waitForApi(
    request,
    '/api/vitals',
    (d: { pages: { vitals: Record<string, unknown> }[] }) => d.pages.some((p) => 'lcp' in p.vitals),
    'no vitals',
  )

  const page = await context.newPage()
  await page.goto(MOCK_SENTRY_UI)
  await expect(page.locator('.card', { hasText: '最常發生的 Issues' })).toContainText('華容道測試錯誤')
  await shot(page, 'dashboard')

  await page.goto(`${MOCK_SENTRY_UI}/issues`)
  await expect(page.getByTestId('issue-row').filter({ hasText: /華容道測試錯誤/ })).toBeVisible()
  await shot(page, 'issues')

  await page.goto(`${MOCK_SENTRY_UI}/events/${event.id}`)
  await expect(page.getByTestId('breadcrumbs')).toBeVisible()
  await expect(page.locator('.stack__frames')).toContainText('throwTestError')
  await page.screenshot({ path: `${OUT}event-detail.png`, fullPage: true })

  await page.goto(`${MOCK_SENTRY_UI}/replays/${event.replayId}`)
  const replayed = page.frameLocator('[data-testid="replay-player"] iframe')
  await expect(replayed.locator('[data-piece="caocao"]')).toBeAttached()
  await page.waitForTimeout(1500)
  await shot(page, 'replay')

  await page.goto(`${MOCK_SENTRY_UI}/vitals`)
  await expect(page.locator('.vitals-table [data-vital="lcp"] .rating').first()).toBeVisible()
  await shot(page, 'vitals')
})
