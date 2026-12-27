import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test, expect } from '@playwright/test'
import { HUARONGDAO, MOCK_SENTRY_API, MOCK_SENTRY_UI } from '../urls'
import { about, clearEvents, snap, waitForApi, waitForEvent } from './helpers'

test.beforeEach(async ({ request }) => {
  await clearEvents(request)
})

test('事件列表點進所屬 Issue，Breadcrumbs 區段列出操作', about('在華容道移動棋子後按「回報目前狀態」，確認事件出現在 mock-sentry 事件列表，點進去開啟它所屬的 Issue 頁，Breadcrumbs 區段列出 game.select、game.move 與帶 data-sentry-id 的 ui.click。'), async ({ page, request }) => {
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

  // an event opens inside its issue
  await expect(page).toHaveURL(/\/issues\/[0-9a-f]+\?event=[0-9a-f]+/)
  await expect(page.getByRole('heading', { level: 1, name: '華容道目前狀態回報' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Breadcrumbs' })).toBeVisible()
  const crumbs = page.getByTestId('breadcrumbs').getByRole('listitem')
  await expect(crumbs.filter({ hasText: /game\.select.*選取 兵/ })).toBeVisible()
  await expect(crumbs.filter({ hasText: /game\.move.*兵 往 right 移動/ })).toBeVisible()
  await expect(crumbs.filter({ hasText: /ui\.click.*點擊 piece-soldier3/ })).toBeVisible()
  await expect(crumbs.filter({ hasText: /ui\.click.*點擊 report-state/ })).toBeVisible()
  // the chips narrow the list down to one kind of breadcrumb
  await page.getByRole('button', { name: /^點擊與輸入/ }).click()
  await expect(crumbs.filter({ hasText: 'game.select' })).toHaveCount(0)
  await expect(crumbs.filter({ hasText: /點擊 piece-soldier3/ })).toBeVisible()
  await page.getByTestId('breadcrumbs').scrollIntoViewIfNeeded()
  await snap(page, 'Issue 頁：Breadcrumbs 區段')
})

test('錯誤事件在所屬 Issue 頁顯示 stack trace 與原始 JSON', about('按「送出測試錯誤」丟出例外，開啟 /events/<id> 會轉到所屬 Issue 頁，Stack Trace 標出 throwTestError（src/App.vue）為「你的程式碼」，「原始 JSON」在抽屜裡顯示事件內容，不會換頁。'), async ({ page, request }) => {
  await page.goto(HUARONGDAO)
  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  const event = await waitForEvent(request, /華容道測試錯誤/)

  await page.goto(`${MOCK_SENTRY_UI}/events/${event.id}`)
  await expect(page).toHaveURL(new RegExp(`/issues/${event.issueId}\\?event=${event.id}`))
  await expect(page.getByRole('heading', { level: 1, name: /華容道測試錯誤/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Stack Trace' })).toBeVisible()
  const appFrame = page.locator('.stack__frame--app')
  await expect(appFrame).toContainText('throwTestError')
  await expect(appFrame).toContainText('/src/App.vue')
  await expect(appFrame).toContainText('你的程式碼')
  await snap(page, 'Issue 頁：Stack Trace')

  await page.getByRole('button', { name: '原始 JSON' }).click()
  const drawer = page.getByRole('dialog', { name: '原始 JSON' })
  await expect(drawer).toBeVisible()
  await expect(drawer.locator('.json')).toContainText(`"event_id": "${event.id}"`)
  await snap(page, '原始 JSON 抽屜')
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await expect(page).toHaveURL(new RegExp(`/issues/${event.issueId}`))
})

test('Stack frame 經 source map 換回原始碼行號', about('按「送出測試錯誤」後，確認 mock-sentry 用 source map 把最上層的專案 frame 換回 src/App.vue 裡 throw new Error(...) 的那一行（第 87 行，介紹影片引用此行號），保留瀏覽器回報的轉換後位置，且 Issue 詳情的 culprit 與 Stack Trace 都顯示 App.vue:87。'), async ({ page, request }) => {
  // the line huarongdao actually throws on, read from the source so the test points at the real cause if it moves
  const source = readFileSync(fileURLToPath(new URL('../../huarongdao/src/App.vue', import.meta.url)), 'utf8')
  const throwLine = source.split('\n').findIndex((l) => l.includes('throw new Error(`華容道測試錯誤')) + 1
  expect(throwLine, 'remotion 影片引用 App.vue 第 87 行').toBe(87)

  await page.goto(HUARONGDAO)
  await page.getByRole('button', { name: '送出測試錯誤' }).click()
  const event = await waitForEvent(request, /華容道測試錯誤/)

  const detail = await (await request.get(`${MOCK_SENTRY_API}/api/events/${event.id}`)).json()
  const top = detail.exceptions[0].frames.find(
    (f: { inApp: boolean; filename: string | null }) => f.inApp && !/node_modules|\.vite\/deps/.test(f.filename ?? ''),
  )
  expect(top).toMatchObject({ function: 'throwTestError', lineno: throwLine })
  expect(new URL(top.filename).pathname).toBe('/src/App.vue')
  // Vite's dev server reports the compiled module's line; it is kept as `generated`
  expect(top.generated.lineno).not.toBe(throwLine)

  await page.goto(`${MOCK_SENTRY_UI}/issues/${event.issueId}?event=${event.id}`)
  await expect(page.locator('.issue-head__culprit')).toHaveText(`throwTestError · src/App.vue:${throwLine}`)
  await snap(page, 'Issue 標頭：culprit 顯示 src/App.vue:87')
  const appFrame = page.locator('.stack__frame--app')
  await expect(appFrame).toContainText(`/src/App.vue:${throwLine}:`)
  await expect(appFrame.locator('.stack__file')).toHaveAttribute('title', /建置後的位置：\/src\/App\.vue:\d+/)
  // the hover text is a native tooltip (not drawn in screenshots), so it is asserted above
  await appFrame.hover()
  await snap(page, 'Stack Trace：你的程式碼在 /src/App.vue:87（滑過檔名顯示建置後的位置）')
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
  const row = page.getByTestId('issue-row').filter({ hasText: /華容道測試錯誤/ })
  await expect(row).toHaveCount(1)
  await expect(row.getByTestId('issue-count')).toHaveText('2')
  await expect(row).toContainText('Error: 華容道測試錯誤（第 <n> 步）')
  await expect(row).toContainText('throwTestError')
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

test('Issue 頁的 Session Replay 區段播放出錯前的畫面', about('操作後送出測試錯誤，等 replay 片段上傳，確認 Issue 頁的「這筆有 Replay」捲到 Session Replay 區段，播放器重建出華容道的盤面，並標出錯誤發生的時間點。'), async ({ page, request }) => {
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

  await page.goto(`${MOCK_SENTRY_UI}/issues/${event.issueId}?event=${event.id}`)
  await page.getByRole('link', { name: '這筆有 Replay' }).click()
  const section = page.locator('#replay')
  await expect(section.getByRole('button', { pressed: true })).toContainText(event.replayId!.slice(0, 8))

  // rrweb rebuilds the game's DOM inside the player's iframe.
  const replayed = section.frameLocator('[data-testid="replay-player"] iframe')
  await expect(replayed.locator('[data-piece="caocao"]')).toBeAttached()
  await expect(section).toContainText(/錯誤發生於 \d\d:\d\d/)
  await expect(section.getByRole('button', { name: '跳到錯誤' })).toBeVisible()
  await expect(section.getByRole('button', { name: /華容道測試錯誤/ })).toBeVisible() // the error in the step list
  await section.scrollIntoViewIfNeeded()
  await snap(page, 'Issue 頁：Session Replay 區段')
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
  const tile = page.locator('.tile').filter({ has: page.locator('.tile__label', { hasText: '錯誤' }) })
  await expect(tile.locator('.tile__value')).toHaveText('1')
  await expect(tile).toContainText('最近一筆')
  await expect(page.getByRole('img', { name: '近 30 分鐘每分鐘事件數' })).toBeVisible()
  await expect(page.locator('.card', { hasText: '最常發生的 Issues' })).toContainText('華容道測試錯誤')
})

test('清除全部會清空事件、replay 與 Web Vitals', about('先累積事件、replay 與 Web Vitals 樣本，在儀表板按「清除全部資料」並確認後，確認 /api/stats 的各項計數全部歸零。'), async ({ context, request }) => {
  const game = await context.newPage()
  await game.goto(HUARONGDAO)
  await game.getByRole('button', { name: '送出測試錯誤' }).click()
  const event = await waitForEvent(request, /華容道測試錯誤/)
  await waitForApi(request, '/api/replays', (r: { id: string }[]) => r.some((x) => x.id === event.replayId), 'no replay')
  // closing flushes the last vitals; after that nothing else can arrive
  await game.close({ runBeforeUnload: true })
  await waitForApi(request, '/api/stats', (s: { vitalSampleCount: number }) => s.vitalSampleCount > 0, 'no vitals')

  const page = await context.newPage()
  await page.goto(MOCK_SENTRY_UI)
  await page.getByRole('button', { name: '清除全部資料' }).click()
  await page.getByRole('button', { name: '確定清除' }).click()
  await expect(page.getByText('尚無 issue。')).toBeVisible()

  const stats = await (await request.get(`${MOCK_SENTRY_API}/api/stats`)).json()
  expect(stats).toMatchObject({ eventCount: 0, issueCount: 0, replayCount: 0, vitalSampleCount: 0, logCount: 0 })
})
