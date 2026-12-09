import { test, expect } from '@playwright/test'
import { HUARONGDAO, MOCK_SENTRY_UI } from '../urls'
import { clearEvents, waitForEvent } from './helpers'

test.beforeEach(async ({ request }) => {
  await clearEvents(request)
})

test('事件列表與 breadcrumbs 詳情頁顯示收到的事件', async ({ page, request }) => {
  // Produce a real event through the Sentry SDK in the game.
  await page.goto(HUARONGDAO)
  await page.locator('[data-piece="soldier3"]').click()
  await page.keyboard.press('ArrowRight')
  await page.getByRole('button', { name: '回報目前狀態' }).click()
  await waitForEvent(request, '華容道目前狀態回報')

  await page.goto(MOCK_SENTRY_UI)
  const link = page.getByRole('link', { name: '華容道目前狀態回報' })
  await expect(link).toBeVisible()
  await link.click()

  await expect(page).toHaveURL(/\/events\/[0-9a-f]+$/)
  await expect(page.getByRole('heading', { name: '華容道目前狀態回報' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Breadcrumbs（\d+）$/ })).toBeVisible()
  const crumbs = page.locator('table.breadcrumbs')
  await expect(crumbs.getByRole('row', { name: /game\.select.*選取 兵/ })).toBeVisible()
  await expect(crumbs.getByRole('row', { name: /game\.move.*兵 往 right 移動/ })).toBeVisible()
  await expect(crumbs.getByRole('row', { name: /ui\.click.*點擊 piece-soldier3/ })).toBeVisible()
  await expect(crumbs.getByRole('row', { name: /ui\.click.*點擊 report-state/ })).toBeVisible()
})

test('清除全部會清空事件列表', async ({ page, request }) => {
  await page.goto(HUARONGDAO)
  await page.getByRole('button', { name: '回報目前狀態' }).click()
  await waitForEvent(request, '華容道目前狀態回報')

  await page.goto(MOCK_SENTRY_UI)
  await page.getByRole('button', { name: '清除全部' }).click()
  await expect(page.getByText('尚未收到任何事件。')).toBeVisible()
})
