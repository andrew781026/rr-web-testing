import { test, expect } from '@playwright/test'
import { HUARONGDAO, MOCK_SENTRY_API, MOCK_SENTRY_UI } from '../urls'
import { about, clearEvents, snap, waitForApi, waitForEvent } from './helpers'

test.beforeEach(async ({ request }) => {
  await clearEvents(request)
})

test('事件列表與 breadcrumbs 詳情頁顯示收到的事件', about('在華容道移動棋子後按「回報目前狀態」，確認事件出現在 mock-sentry 事件列表，詳情頁列出 game.select、game.move 與帶 data-sentry-id 的 ui.click breadcrumbs。'), async ({ page, request }) => {
  // Produce a real event through the Sentry SDK in the game.
  await page.goto(HUARONGDAO)
  await page.locator('[data-piece="soldier3"]').click()
  await page.keyboard.press('ArrowRight')
  await page.getByRole('button', { name: '回報目前狀態' }).click()
  await waitForEvent(request, '華容道目前狀態回報')

  await page.goto(`${MOCK_SENTRY_UI}/events`)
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
  await snap(page, '事件詳情：Breadcrumbs')
})

test('錯誤事件顯示 stack trace，並連到所屬 issue', about('按「送出測試錯誤」丟出例外，確認事件詳情頁的 Stack Trace 指到 throwTestError（src/App.vue），並能從「查看同類事件」連到所屬 Issue。'), async ({ page, request }) => {
  await page.goto(HUARONGDAO)
  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  const event = await waitForEvent(request, /華容道測試錯誤/)

  await page.goto(`${MOCK_SENTRY_UI}/events/${event.id}`)
  await expect(page.getByRole('heading', { name: 'Stack Trace' })).toBeVisible()
  await expect(page.locator('.stack__frames')).toContainText('throwTestError')
  await expect(page.locator('.stack__frames')).toContainText('/src/App.vue')
  await snap(page, '事件詳情：Stack Trace')

  await page.getByRole('link', { name: '查看同類事件' }).click()
  await expect(page).toHaveURL(new RegExp(`/issues/${event.issueId}$`))
  await expect(page.getByRole('heading', { name: /華容道測試錯誤/ })).toBeVisible()
})

test('同類錯誤合併成一個 issue 並累計次數', about('在不同步數各送出一次測試錯誤，確認兩筆事件依錯誤類型與出錯位置合併成同一個 Issue，Issues 列表的次數為 2。'), async ({ page, request }) => {
  await page.goto(HUARONGDAO)
  // The two errors differ ("第 0 步" vs "第 1 步") but share type and throw site, so they group.
  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  await page.locator('[data-piece="soldier3"]').click()
  await page.keyboard.press('ArrowRight')
  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  await waitForApi(
    request,
    '/api/issues',
    (issues: { title: string; count: number }[]) => issues.find((i) => /華容道測試錯誤/.test(i.title) && i.count === 2),
    'two test errors were never grouped into one issue',
  )

  await page.goto(`${MOCK_SENTRY_UI}/issues`)
  const row = page.getByRole('row', { name: /華容道測試錯誤/ })
  await expect(row).toHaveCount(1)
  await expect(row.getByRole('cell').nth(2)).toHaveText('2')
  await snap(page, 'Issues 列表')
})

test('搜尋與等級篩選只留下符合的事件', about('送出一筆 info 與一筆 error 事件，確認事件列表的「等級」篩選與「搜尋」關鍵字只留下符合的事件，查無結果時顯示提示。'), async ({ page, request }) => {
  await page.goto(HUARONGDAO)
  await page.getByRole('button', { name: '回報目前狀態' }).click()
  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  await waitForEvent(request, '華容道目前狀態回報')
  await waitForEvent(request, /華容道測試錯誤/)

  await page.goto(`${MOCK_SENTRY_UI}/events`)
  const rows = page.locator('table.data-table tbody tr')
  await expect(rows).toHaveCount(2)

  await page.getByLabel('等級').selectOption('error')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('華容道測試錯誤')

  await page.getByLabel('等級').selectOption('')
  await page.getByLabel('搜尋').fill('狀態')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('華容道目前狀態回報')

  await page.getByLabel('搜尋').fill('不存在的字')
  await expect(page.getByText('沒有符合條件的事件。')).toBeVisible()
})

test('事件列表即時更新，不需重新整理', about('先開著 mock-sentry 事件列表，再從另一個分頁送出事件，確認列表透過 SSE 即時出現新事件，不需重新整理。'), async ({ context, request }) => {
  const viewer = await context.newPage()
  await viewer.goto(`${MOCK_SENTRY_UI}/events`)
  await expect(viewer.getByTestId('live-status')).toHaveText(/即時更新中/)
  await expect(viewer.getByText('尚未收到任何事件。')).toBeVisible()

  const game = await context.newPage()
  await game.goto(HUARONGDAO)
  await game.getByRole('button', { name: '回報目前狀態' }).click()
  await waitForEvent(request, '華容道目前狀態回報')

  await expect(viewer.getByRole('link', { name: '華容道目前狀態回報' })).toBeVisible()
  await snap(viewer, '即時更新後的事件列表')
})

test('錯誤連結到 session replay，並可播放出錯前的畫面', about('操作後送出測試錯誤，等 replay 片段上傳，確認事件頁的「觀看出錯前的操作」連到 Session Replay，播放器重建出華容道的盤面。'), async ({ page, request }) => {
  await page.goto(HUARONGDAO)
  await page.locator('[data-piece="soldier3"]').click()
  await page.keyboard.press('ArrowRight')
  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  const event = await waitForEvent(request, /華容道測試錯誤/)
  expect(event.replayId).toBeTruthy()
  // The SDK uploads replay segments on its own schedule (about every 5 s).
  await waitForApi(
    request,
    '/api/replays',
    (replays: { id: string; errorIds: string[] }[]) => replays.find((r) => r.id === event.replayId),
    'replay never reached mock-sentry',
  )

  await page.goto(`${MOCK_SENTRY_UI}/events/${event.id}`)
  await page.getByRole('link', { name: '▶ 觀看出錯前的操作' }).click()
  await expect(page).toHaveURL(new RegExp(`/replays/${event.replayId}$`))

  // rrweb rebuilds the game's DOM inside the player's iframe.
  const replayed = page.frameLocator('[data-testid="replay-player"] iframe')
  await expect(replayed.locator('[data-piece="caocao"]')).toBeAttached()
  await snap(page, 'Session Replay 播放')
  await expect(page.locator('.related')).toContainText('華容道測試錯誤')
})

test('Web Vitals 依頁面顯示 p75 與評等', about('開啟華容道並互動後關閉分頁觸發上報，確認 Web Vitals 頁面為首頁列出 LCP、FCP、TTFB 的 p75 與評等。'), async ({ context, request }) => {
  const game = await context.newPage()
  await game.goto(HUARONGDAO)
  await game.locator('[data-piece="soldier3"]').click() // an interaction, for INP
  await game.waitForTimeout(500)
  await game.close({ runBeforeUnload: true }) // LCP/CLS/INP are reported when the page is hidden
  await waitForApi(
    request,
    '/api/vitals',
    (data: { pages: { page: string; vitals: Record<string, unknown> }[] }) =>
      data.pages.find((p) => p.page === '/' && 'lcp' in p.vitals && 'fcp' in p.vitals && 'ttfb' in p.vitals),
    'web vitals never reached mock-sentry',
  )

  const page = await context.newPage()
  await page.goto(`${MOCK_SENTRY_UI}/vitals`)
  const row = page.locator('.vitals-table tbody tr', { hasText: '/' })
  for (const vital of ['lcp', 'fcp', 'ttfb']) {
    await expect(row.locator(`[data-vital="${vital}"] .rating`)).toHaveText(/良好|待改善|不佳/)
  }
})

test('儀表板顯示統計與最常發生的 issues', about('送出一筆測試錯誤，確認儀表板的「錯誤」統計為 1、顯示事件時間軸圖表，並在「最常發生的 Issues」列出該錯誤。'), async ({ page, request }) => {
  await page.goto(HUARONGDAO)
  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  await waitForEvent(request, /華容道測試錯誤/)

  await page.goto(MOCK_SENTRY_UI)
  await expect(page.getByRole('heading', { name: '儀表板' })).toBeVisible()
  await expect(page.locator('.tile', { hasText: '錯誤' }).locator('.tile__value')).toHaveText('1')
  await expect(page.getByRole('img', { name: '近 30 分鐘每分鐘事件數' })).toBeVisible()
  await expect(page.locator('.card', { hasText: '最常發生的 Issues' })).toContainText('華容道測試錯誤')
})

test('清除全部會清空事件、replay 與 Web Vitals', about('先累積事件、replay 與 Web Vitals 樣本，按事件頁的「清除全部」後，確認 /api/stats 的各項計數全部歸零。'), async ({ context, request }) => {
  const game = await context.newPage()
  await game.goto(HUARONGDAO)
  await game.getByRole('button', { name: '送出測試錯誤' }).click()
  const event = await waitForEvent(request, /華容道測試錯誤/)
  await waitForApi(request, '/api/replays', (r: { id: string }[]) => r.some((x) => x.id === event.replayId), 'no replay')
  // closing flushes the last vitals; after that nothing else can arrive
  await game.close({ runBeforeUnload: true })
  await waitForApi(request, '/api/stats', (s: { vitalSampleCount: number }) => s.vitalSampleCount > 0, 'no vitals')

  const page = await context.newPage()
  await page.goto(`${MOCK_SENTRY_UI}/events`)
  await page.getByRole('button', { name: '清除全部' }).click()
  await expect(page.getByText('尚未收到任何事件。')).toBeVisible()

  const stats = await (await request.get(`${MOCK_SENTRY_API}/api/stats`)).json()
  expect(stats).toMatchObject({ eventCount: 0, issueCount: 0, replayCount: 0, vitalSampleCount: 0, logCount: 0 })
})
