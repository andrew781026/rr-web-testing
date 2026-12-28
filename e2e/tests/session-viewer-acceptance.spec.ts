// Session 紀錄檢視器（session-viewer）的 QA 驗收測試：正面與反面案例。
// fixture 都是合成資料（e2e/fixtures/session-viewer/），不含任何真實 session。
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { SESSION_VIEWER } from '../urls'
import { about, snap } from './helpers'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../..')
const FIXTURES = path.join(repoRoot, 'e2e/fixtures/session-viewer')
const FIXTURE = path.join(FIXTURES, 'acceptance.session.json')
const fixture = () => JSON.parse(fs.readFileSync(FIXTURE, 'utf8'))

/** 記錄頁面錯誤與 alert 對話框，測試結束時兩者都應為空 */
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('dialog', (d) => {
    errors.push(`dialog: ${d.message()}`)
    void d.dismiss()
  })
  return errors
}

/** 從載入畫面以「選擇 session.json」開啟一份資料 */
async function openJson(page: Page, data: unknown, name = 'session.json') {
  await page.goto(SESSION_VIEWER)
  const buffer = Buffer.from(typeof data === 'string' ? data : JSON.stringify(data))
  await page.locator('[data-file-input]').setInputFiles({ name, mimeType: 'application/json', buffer })
}

async function openFixture(page: Page) {
  await openJson(page, fixture())
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('QA 驗收用合成 session')
}

const conv = (page: Page) => page.locator('[data-conversation]')
const tool = (page: Page, title: string) => page.locator('[data-tool]').filter({ has: page.locator('.ttitle', { hasText: title }) }).first()

test.describe('Session 紀錄檢視器驗收', () => {
  test('載入失敗的檔案顯示錯誤訊息', about('空檔、壞掉的 JSON、不是 session 的物件、不支援的版本、缺少 turns：載入畫面顯示對應的錯誤訊息，不白畫面、沒有頁面錯誤，之後仍可改開範例'), async ({ page }) => {
    const errors = watchErrors(page)
    const cases: [string, string | RegExp][] = [
      ['', '檔案是空的。'],
      ['{"format":', '不是有效的 JSON 檔'],
      ['[]', '最外層應該是物件'],
      ['{}', '這不是 session 紀錄檔'],
      [JSON.stringify({ format: 'claude-session', version: 2, turns: [] }), '不支援的版本：2'],
      [JSON.stringify({ format: 'claude-session', version: 1 }), '缺少 turns 陣列'],
      [JSON.stringify({ format: 'claude-session', version: 1, turns: [], start: '9點' }), 'start 應為 HH:MM'],
    ]
    for (const [text, msg] of cases) {
      await openJson(page, text)
      await expect(page.locator('[data-load-error]')).toContainText(msg)
      await expect(page.locator('[data-load-screen]')).toBeVisible()
    }
    await snap(page, '載入錯誤')
    await page.locator('[data-sample]').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('儀表板加入深色模式切換')
    expect(errors).toEqual([])
  })

  test('部分資料有問題時照常顯示並列出警告', about('agent 參照不存在、turn 或 agent 格式錯誤時，標頭列出問題、其餘內容照常顯示；沒有任何要求時顯示空狀態'), async ({ page }) => {
    const errors = watchErrors(page)
    const data = fixture()
    data.turns[0].items.push({ kind: 'agent', agent: 9 })
    data.turns.push('不是物件')
    data.agents.push({ role: 'pg' })
    await openJson(page, data)
    const warn = page.locator('[data-warnings]')
    await expect(warn).toContainText('這份紀錄有 3 個問題')
    await expect(warn).toContainText('agent #9 不在紀錄裡')
    await expect(conv(page)).toContainText('找不到 agent #9 的紀錄')
    await expect(page.locator('[data-stat="turns"] .stat-n')).toHaveText('3')
    await snap(page, '資料警告')

    await openJson(page, { format: 'claude-session', version: 1, title: '空的', turns: [], agents: [] })
    await expect(page.locator('[data-empty]')).toHaveText('這份紀錄沒有任何使用者要求。')
    await snap(page, '空 session')
    expect(errors).toEqual([])
  })

  test('標頭、統計數字與執行中提示', about('標頭顯示標題、時間、歷時、分支鏈、版本與 Session ID；統計由資料算出（要求 3、agent 5 含執行中／已停止／失敗、工具 9＋50）；執行中提示 1 個、多個與沒有時各自正確'), async ({ page }) => {
    await openFixture(page)
    const header = page.locator('[data-session-header]')
    await expect(header).toContainText('2026-12-01 09:00 – 10:00')
    await expect(header.locator('[data-stat-duration]')).toHaveText('1 小時')
    await expect(header.locator('.chip')).toHaveText(['main', 'feat/qa', '9.9.9', 'qa000001'])
    await expect(page.locator('[data-stat="turns"] .stat-n')).toHaveText('3')
    await expect(page.locator('[data-stat="agents"]')).toContainText('5Subagent · 1 執行中、1 已停止、1 失敗')
    await expect(page.locator('[data-stat="tools"] .stat-n')).toHaveText('59')
    await expect(page.locator('[data-stat="tools"]')).toContainText('主對話 9，agent 50')
    const notice = page.locator('[data-running-notice]')
    await expect(notice).toContainText('匯出時有 1 個 subagent 仍在執行')
    await notice.getByRole('link', { name: '#3 查列印配色' }).click()
    await expect(page.locator('#agent-3')).toBeInViewport()
    // 本機檔案開啟時前一段沒有可連的位置：顯示成不可點的文字
    await expect(page.locator('[data-session-link="prev"]')).toHaveJSProperty('tagName', 'SPAN')
    await expect(page.locator('[data-session-link="prev"]')).toContainText('前一段 QA')
    await expect(page.locator('[data-session-link="next"]')).toHaveCount(0)
    await page.evaluate(() => window.scrollTo(0, 0))
    await snap(page, '標頭與統計')

    const multi = fixture()
    multi.agents[4].status = 'running'
    await openJson(page, multi)
    await expect(page.locator('[data-running-notice]')).toContainText('匯出時有 2 個 subagent 仍在執行：#3、#5')

    const none = fixture()
    for (const a of none.agents) a.status = 'done'
    await openJson(page, none)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('[data-running-notice]')).toHaveCount(0)
    await expect(page.locator('[data-stat="agents"]')).toContainText(/^5Subagent$/)
  })

  test('以 ?src 開啟同網站檔案並沿前後 session 連結切換', about('?src 指向同網站的 session.json 能開啟，前後 session 連結可來回切換；檔案 404 與跨網站網址會被拒絕，且不會對其他網站發出請求'), async ({ page }) => {
    const errors = watchErrors(page)
    await page.route((url) => url.pathname.startsWith('/qa-fixtures/'), (route) => {
      const file = path.join(FIXTURES, path.basename(new URL(route.request().url()).pathname))
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' })
      return route.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(file) })
    })
    const external: string[] = []
    page.on('request', (r) => {
      if (new URL(r.url()).hostname.endsWith('example.com')) external.push(r.url())
    })
    await page.goto(`${SESSION_VIEWER}/?src=/qa-fixtures/acceptance.session.json`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('QA 驗收用合成 session')
    await page.locator('[data-session-link="prev"]').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('前一段 QA')
    await expect(page).toHaveURL(/src=%2Fqa-fixtures%2Fprev\.session\.json/)
    await page.locator('[data-session-header] [data-session-link="next"]').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('QA 驗收用合成 session')
    await snap(page, '以 src 開啟')

    await page.goto(`${SESSION_VIEWER}/?src=/qa-fixtures/nope.json`)
    await expect(page.locator('[data-load-error]')).toContainText('找不到檔案：/qa-fixtures/nope.json')
    await page.goto(`${SESSION_VIEWER}/?src=${encodeURIComponent('https://example.com/session.json')}`)
    await expect(page.locator('[data-load-error]')).toContainText('只能開啟和檢視器同一個網站的檔案')
    await page.goto(`${SESSION_VIEWER}/?src=${encodeURIComponent('//example.com/session.json')}`)
    await expect(page.locator('[data-load-error]')).toContainText('只能開啟和檢視器同一個網站的檔案')
    await snap(page, '拒絕跨網站 src')
    expect(external).toEqual([])
    expect(errors).toEqual([])
  })

  test('時間軸、總覽表與左側目錄', about('時間軸 pin 跳到對應要求、執行中 agent 是開放端、已停止有結束標記；總覽表每列一個要求；目錄長要求截斷、狀態點有標籤、點 agent 會標為目前位置'), async ({ page }) => {
    await openFixture(page)
    const tl = page.locator('[data-timeline]')
    await expect(tl).toHaveAttribute('aria-label', /.+/)
    await expect(tl.locator('[data-pin]')).toHaveCount(3)
    await expect(tl.locator('[data-lane="3"] .bar')).toHaveClass(/bar-open/)
    await expect(tl.locator('[data-lane="4"] .bar-end')).toHaveCount(1)
    await expect(tl.locator('.brn')).toHaveText(['main', 'feat/qa'])
    await tl.locator('[data-pin="2"]').click()
    await expect(page).toHaveURL(/#turn-2$/)
    await expect(page.locator('#turn-2')).toBeInViewport()

    const rows = page.locator('[data-overview] tbody tr')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(1)).toContainText('<img src=x onerror=alert(1)> 查一下')
    await expect(rows.nth(0).locator('.role')).toHaveText(['#1 designer', '#2 pg'])

    const turns = page.locator('[data-nav="turns"] a')
    await expect(turns).toHaveCount(3)
    await expect(turns.first().locator('.t')).toContainText('…')
    await expect(turns.nth(2).getByRole('img')).toHaveAttribute('aria-label', '已中斷')
    const agents = page.locator('[data-nav="agents"] a')
    await expect(agents).toHaveCount(5)
    await agents.nth(4).click()
    await expect(agents.nth(4)).toHaveAttribute('aria-current', 'location')
    await expect(page.locator('#agent-5')).toBeInViewport()
    await page.evaluate(() => window.scrollTo(0, 0))
    await snap(page, '時間軸與目錄')
  })

  test('對話項目與 agent 卡片的各種狀態', about('工具群組、Edit 差異、系統以外的標記；agent 卡片的 prompt 收合、SendMessage、回報、執行中「尚未回報」、已停止、失敗「回報（未完成）」；未知角色使用一般樣式；找不到的交辦顯示提示'), async ({ page }) => {
    await openFixture(page)
    const group = page.locator('[data-tool-group]')
    await expect(group).toHaveCount(1)
    await expect(group.locator('.tsum')).toContainText('3 個工具呼叫Glob、Grep、Read1 個錯誤')
    await expect(tool(page, 'src/b.ts').locator('.diff')).toHaveText('+2 −1')
    await expect(tool(page, 'src/a.ts').locator('.tmeta')).toHaveText('5 行 · 已收合')

    const a1 = page.locator('#agent-1')
    const fold = a1.locator('.fold')
    await expect(fold).toHaveAttribute('aria-expanded', 'false')
    await expect(fold).toContainText('交辦的 prompt')
    await fold.click()
    await expect(a1.locator('.task.prompt')).toHaveText('請整理深色 token。')
    await expect(page.locator('#agent-2 [data-thread="message"]')).toContainText('主 agent 追加訊息（SendMessage）token 已完成09:16')
    await expect(page.locator('#agent-2 [data-thread="report"]')).toContainText('回報（SubagentHandback）')
    await expect(page.locator('#agent-3')).toContainText('尚未回報匯出時這個 agent 仍在執行')
    await expect(page.locator('#agent-4 [data-thread="stopped"]')).toContainText('使用者要求停止')
    await expect(page.locator('#agent-5 [data-thread="report"]')).toContainText('回報（未完成）')
    await expect(page.locator('#agent-5 .card-head')).toContainText('失敗')
    await expect(page.locator('#agent-5 .role').first()).toHaveClass(/r-gen/)

    await expect(page.locator('[data-item="missing-agent"]')).toContainText('交辦「不存在的 agent」，但匯出時找不到它的 subagent 紀錄')
    await expect(page.locator('[data-item="notify"]')).toContainText('背景工作通知')
    await expect(page.locator('[data-item="marker-stop"]')).toContainText('停止#4 跑回歸（使用者要求停止）')
    await expect(page.locator('[data-item="marker-interrupt"]')).toContainText('使用者中斷了這次操作')
    await expect(page.locator('[data-item="marker-clear"]')).toContainText('/clear')
    await expect(page.locator('.endcap')).toContainText('紀錄到 10:00 結束 · #3 researcher 尚未回報')
    await page.locator('#agent-3').scrollIntoViewIfNeeded()
    await snap(page, 'agent 卡片狀態')
  })

  test('顯示篩選、系統標記與全部展開／收合', about('只看對話隱藏 agent 卡片、只看 agent 隱藏對話與工具、取消顯示工具呼叫後工具都隱藏；系統標記預設隱藏並顯示筆數；全部展開與收合作用到每個工具呼叫與 prompt'), async ({ page }) => {
    await openFixture(page)
    const c = conv(page)
    await expect(c.locator('[data-agent]')).toHaveCount(5)
    await page.getByRole('radio', { name: '只看對話' }).check()
    await expect(c.locator('[data-agent]')).toHaveCount(0)
    await expect(c.locator('[data-item="user"]')).toHaveCount(3)
    await expect(c.locator('[data-item="marker-interrupt"]')).toHaveCount(1)
    await expect(c.locator('[data-item="marker-stop"]')).toHaveCount(0)
    await page.getByRole('radio', { name: '只看 agent' }).check()
    await expect(c.locator('[data-agent]')).toHaveCount(5)
    await expect(c.locator('[data-item="user"], [data-tool], [data-tool-group]')).toHaveCount(0)
    await snap(page, '只看 agent')
    await page.getByRole('radio', { name: '全部' }).check()
    await page.locator('[data-toggle="tools"]').uncheck()
    await expect(c.locator('[data-tool], [data-tool-group]')).toHaveCount(0)
    await page.locator('[data-toggle="tools"]').check()

    await expect(c.locator('[data-item="system"]')).toHaveCount(0)
    await expect(page.getByText('已隱藏 2 筆')).toBeVisible()
    await page.locator('[data-toggle="system"]').check()
    await expect(c.locator('[data-item="system"]')).toHaveCount(2)
    await expect(c.locator('[data-item="system"]').first()).toContainText('[harness: agent qa1 finished, 2 tool uses]')

    const closed = c.locator('.tsum[aria-expanded="false"]:not([disabled]), .fold[aria-expanded="false"]')
    await page.getByRole('button', { name: '全部展開' }).click()
    await expect(closed).toHaveCount(0)
    await expect(c.locator('.task.prompt')).toHaveCount(5)
    await snap(page, '全部展開')
    // 「全部展開」之後才建立的元素：切換篩選讓卡片與工具重新建立、晚開的抽屜，都應一開始就展開
    await page.getByRole('radio', { name: '只看對話' }).check()
    await page.getByRole('radio', { name: '全部' }).check()
    await page.locator('[data-toggle="tools"]').uncheck()
    await page.locator('[data-toggle="tools"]').check()
    await expect(c.locator('[data-agent]')).toHaveCount(5)
    await expect(c.locator('[data-tool-group] [data-tool]')).toHaveCount(3)
    await expect(closed).toHaveCount(0)
    await expect(c.locator('.task.prompt')).toHaveCount(5)
    await page.locator('#agent-2 [data-open-drawer]').click()
    const drawer = page.getByRole('dialog')
    await expect(drawer.locator('[data-tool] .tsum:not([disabled])')).toHaveCount(2)
    await expect(drawer.locator('[data-tool] .tsum[aria-expanded="false"]:not([disabled])')).toHaveCount(0)
    await snap(page, '全部展開後開啟抽屜')
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: '全部收合' }).click()
    await expect(c.locator('.tsum[aria-expanded="true"], .fold[aria-expanded="true"]')).toHaveCount(0)
    // 全部收合後手動展開群組：裡面的工具維持收合
    await c.locator('[data-tool-group] > .tsum').click()
    await expect(c.locator('[data-tool-group] [data-tool] .tsum[aria-expanded="true"]')).toHaveCount(0)
    await page.getByRole('radio', { name: '只看對話' }).check()
    await page.getByRole('radio', { name: '全部' }).check()
    await expect(c.locator('.task.prompt')).toHaveCount(0)
  })

  test('沒有系統標記時不顯示隱藏筆數', about('紀錄裡沒有任何 harness 系統標記時，「顯示系統標記」旁不出現「已隱藏 0 筆」；有標記時才顯示筆數'), async ({ page }) => {
    const data = fixture()
    for (const t of data.turns) t.items = t.items.filter((i: { kind: string }) => i.kind !== 'system')
    await openJson(page, data)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('label.check', { hasText: '顯示系統標記' })).toHaveText('顯示系統標記')
    await expect(page.getByText(/已隱藏 \d+ 筆/)).toHaveCount(0)
    await snap(page, '沒有系統標記')
  })

  test('長輸出與錯誤結果的收合', about('剛好 20 行直接顯示、21 行預設收合並顯示最後一行、錯誤 30 行先顯示前 14 行並可顯示全部、沒有結果的錯誤顯示「沒有結果紀錄」、Edit 差異上色'), async ({ page }) => {
    await openFixture(page)
    const t20 = tool(page, '輸出剛好二十行')
    await t20.locator('.tsum').click()
    await expect(t20.locator('.collapsed')).toHaveCount(0)
    await expect(t20.locator('pre').last()).toContainText('line-20')

    const t21 = tool(page, '輸出二十一行')
    await t21.locator('.tsum').click()
    await expect(t21.locator('.collapsed')).toContainText('21 行輸出，超過 20 行預設收合 · 最後一行：row-21')
    await t21.getByRole('button', { name: '展開' }).click()
    await expect(t21.locator('pre').last()).toContainText('row-01')
    await expect(t21.locator('pre').last()).toContainText('row-21')
    await t21.getByRole('button', { name: '收合', exact: true }).click()
    await expect(t21.locator('.collapsed')).toBeVisible()

    const te = tool(page, '錯誤三十行')
    await expect(te.locator('.terr')).toHaveText('錯誤')
    await te.locator('.tsum').click()
    await expect(te.locator('.tlabel').last()).toContainText('30 行，超過 20 行預設收合；錯誤輸出先顯示前 14 行')
    const pre = te.locator('.code.err pre')
    await expect(pre).toContainText('err-14')
    await expect(pre).not.toContainText('err-15')
    await snap(page, '錯誤輸出收合')
    await te.getByRole('button', { name: '顯示全部 30 行' }).click()
    await expect(te.locator('.code.err pre')).toContainText('err-30')

    const push = tool(page, '推送到遠端')
    await push.locator('.tsum').click()
    await expect(push).toContainText('沒有結果紀錄')
    const edit = tool(page, 'src/b.ts')
    await edit.locator('.tsum').click()
    await expect(edit.locator('pre')).toContainText('+ new')
    await snap(page, '長輸出展開')
  })

  test('超長輸出不會拖垮頁面', about('一萬兩千行的工具結果預設收合，展開後能在時限內顯示最後一行，捲動頁面不出現頁面錯誤'), async ({ page }) => {
    const errors = watchErrors(page)
    const data = fixture()
    const huge = Array.from({ length: 12000 }, (_, i) => `huge line ${i + 1}`).join('\n')
    data.turns[0].items.splice(1, 0, { kind: 'tool', name: 'Bash', title: '超長輸出', command: 'cat big.log', output: huge })
    await openJson(page, data)
    const t = tool(page, '超長輸出')
    await t.locator('.tsum').click()
    await expect(t.locator('.collapsed')).toContainText('12000 行輸出')
    const started = Date.now()
    await t.getByRole('button', { name: '展開' }).click()
    await expect(t.locator('pre').last()).toContainText('huge line 12000', { timeout: 10_000 })
    expect(Date.now() - started).toBeLessThan(10_000)
    await page.mouse.wheel(0, 20000)
    expect(errors).toEqual([])
  })

  test('搜尋：計數、切換、自動展開與範圍', about('按 / 聚焦搜尋框；符合處以 mark 標示並顯示 i / N，Enter、Shift+Enter、↑↓ 循環切換；收合的錯誤輸出含關鍵字時自動展開；篩選掉的內容不計；抽屜開著時只算抽屜內'), async ({ page }) => {
    await openFixture(page)
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('/')
    const search = page.locator('[data-search]')
    await expect(search).toBeFocused()
    const status = page.locator('[data-search-status]')

    await page.keyboard.type('token')
    await expect(status).toContainText(/^1 \/ \d+ 個符合 · Enter 下一個/)
    const total = await conv(page).locator('mark[data-hit]').count()
    expect(total).toBeGreaterThan(2)
    await expect(status).toContainText(`1 / ${total} 個符合`)
    await expect(conv(page).locator('mark.cur')).toHaveCount(1)
    await page.keyboard.press('Enter')
    await expect(status).toContainText(`2 / ${total} 個符合`)
    await page.keyboard.press('Shift+Enter')
    await page.keyboard.press('Shift+Enter')
    await expect(status).toContainText(`${total} / ${total} 個符合`)
    await page.getByRole('button', { name: '下一個符合' }).click()
    await expect(status).toContainText(`1 / ${total} 個符合`)
    await expect(conv(page).locator('mark.cur')).toBeInViewport()

    // 篩選掉的內容不算
    await page.getByRole('radio', { name: '只看對話' }).check()
    await expect.poll(() => conv(page).locator('mark[data-hit]').count()).toBeLessThan(total)
    const convOnly = await conv(page).locator('mark[data-hit]').count()
    await expect(status).toContainText(`/ ${convOnly} 個符合`)
    await page.getByRole('radio', { name: '全部' }).check()

    // 收合的錯誤輸出裡的關鍵字：自動展開並標示
    await search.fill('needle-in-error')
    await expect(status).toContainText('1 / 1 個符合')
    await expect(conv(page).locator('mark.cur')).toHaveText('needle-in-error')
    await expect(conv(page).locator('mark.cur')).toBeInViewport()
    await snap(page, '搜尋自動展開')

    // 只在抽屜內的關鍵字：對話區沒有符合，卡片提示完整過程裡有；開啟抽屜後只算抽屜內
    await search.fill('needle-in-drawer')
    await expect(status).toContainText('沒有符合的內容')
    await expect(page.locator('#agent-2 .card-foot')).toContainText('完整過程裡有符合的內容')
    await page.locator('#agent-2 [data-open-drawer]').click()
    await expect(status).toContainText('1 / 1 個符合（完整過程內）')
    await expect(page.getByRole('dialog').locator('mark.cur')).toHaveText('needle-in-drawer')
    await snap(page, '抽屜內搜尋')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()

    // Esc 清除搜尋，mark 全部移除
    await search.focus()
    await page.keyboard.press('Escape')
    await expect(search).toHaveValue('')
    await expect(page.locator('mark[data-hit]')).toHaveCount(0)
    await expect(status).toHaveCount(0)
  })

  test('搜尋：沒有符合與特殊字元', about('沒有符合時顯示提示且上下按鈕停用；regex 特殊字元與 HTML 字串照字面搜尋，不報錯也不執行'), async ({ page }) => {
    const errors = watchErrors(page)
    await openFixture(page)
    const search = page.locator('[data-search]')
    const status = page.locator('[data-search-status]')
    await search.fill('zzz-沒有這個字')
    await expect(status).toContainText('沒有符合的內容')
    await expect(page.getByRole('button', { name: '下一個符合' })).toBeDisabled()
    await expect(page.getByRole('button', { name: '上一個符合' })).toBeDisabled()
    for (const q of ['.*', '(', '[', '\\', '$']) {
      await search.fill(q)
      await expect(status).toBeVisible()
    }
    await search.fill('.*')
    await expect(status).toContainText('沒有符合的內容')
    await search.fill('<img src=x')
    await expect(status).toContainText('1 / 1 個符合')
    await expect(page.locator('mark.cur')).toHaveText('<img src=x')
    await search.fill('a'.repeat(5000))
    await expect(status).toContainText('沒有符合的內容')
    await snap(page, '搜尋沒有符合')
    expect(errors).toEqual([])
  })

  test('agent 完整過程抽屜', about('抽屜以 dialog 開啟並含麵包屑、模型、Agent ID、完整 prompt、訊息與回報；Esc、關閉鈕、點遮罩都能關閉並把焦點還給觸發按鈕；「回到卡片」捲到卡片；沒有步驟的 agent 顯示提示'), async ({ page }) => {
    const errors = watchErrors(page)
    await openFixture(page)
    const trigger = page.locator('#agent-2 [data-open-drawer]')
    await expect(trigger).toHaveText('開啟完整過程（5 筆）')
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: '#2 實作切換 · 完整過程' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('aria-modal', 'true')
    await expect(dialog.locator('.crumbs')).toContainText('主對話›#2 實作切換')
    await expect(dialog.locator('.meta')).toContainText('09:07–09:29（22 分）')
    await expect(dialog.locator('.chip')).toHaveText(['sonnet', 'qa0002'])
    await expect(dialog.locator('.task')).toContainText('請實作切換鈕，跑 npm run build。')
    await expect(dialog.locator('[data-step]')).toHaveCount(3)
    await expect(dialog.locator('[data-step="message"]')).toContainText('主 agent 傳來訊息（SendMessage）')
    await expect(dialog.locator('[data-step="report"]')).toContainText('回報給主 agent（SubagentHandback）· 09:29')
    await expect(dialog.locator('[data-tool]')).toHaveCount(2)
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    await snap(page, '抽屜')

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()

    await trigger.click()
    await dialog.getByRole('button', { name: '關閉（Esc）' }).click()
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()

    await trigger.click()
    await page.locator('[data-scrim]').click({ position: { x: 40, y: 300 } })
    await expect(dialog).toBeHidden()

    await trigger.click()
    await dialog.getByRole('button', { name: '回到卡片' }).click()
    await expect(dialog).toBeHidden()
    await expect(page).toHaveURL(/#agent-2$/)
    await expect(page.locator('#agent-2')).toBeInViewport()

    await page.locator('#agent-4 [data-open-drawer]').click()
    await expect(page.getByRole('dialog')).toContainText('這個 agent 沒有任何步驟紀錄。')
    await page.keyboard.press('Escape')
    await page.locator('#agent-3 [data-open-drawer]').click()
    await expect(page.getByRole('dialog')).toContainText('執行中')
    await page.keyboard.press('Escape')
    expect(errors).toEqual([])
  })

  test('窄螢幕：版面堆疊、抽屜全寬且沒有水平捲動', about('390px 寬時頁面與抽屜都不出現水平捲軸，抽屜佔滿寬度'), async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openFixture(page)
    const noHScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
    expect(await noHScroll()).toBe(true)
    await snap(page, '窄螢幕')
    await page.locator('#agent-2 [data-open-drawer]').click()
    const box = await page.getByRole('dialog').boundingBox()
    expect(box!.width).toBeGreaterThanOrEqual(389)
    expect(await noHScroll()).toBe(true)
    await snap(page, '窄螢幕抽屜')
  })

  test('配色：自動跟隨系統、手動切換並記住', about('自動時跟隨 prefers-color-scheme；按鈕依序切換 自動 → 淺色 → 深色 → 自動，重新整理後保留選擇；手動淺色會壓過系統深色'), async ({ page }) => {
    const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto(`${SESSION_VIEWER}/?sample`)
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    const btn = page.locator('[data-theme-toggle]')
    await expect(btn).toHaveText('配色：自動')
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/)
    expect(await bg()).toBe('rgb(18, 18, 24)')
    await page.emulateMedia({ colorScheme: 'light' })
    expect(await bg()).toBe('rgb(247, 246, 249)')

    await page.emulateMedia({ colorScheme: 'dark' })
    await btn.click()
    await expect(btn).toHaveText('配色：淺色')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    expect(await bg()).toBe('rgb(247, 246, 249)')
    await btn.click()
    await expect(btn).toHaveText('配色：深色')
    await page.emulateMedia({ colorScheme: 'light' })
    expect(await bg()).toBe('rgb(18, 18, 24)')
    await page.reload()
    await expect(page.locator('[data-theme-toggle]')).toHaveText('配色：深色')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await snap(page, '深色模式')
    await page.locator('[data-theme-toggle]').click()
    await expect(page.locator('[data-theme-toggle]')).toHaveText('配色：自動')
  })

  test('配色：localStorage 不能用時仍可運作', about('瀏覽器禁止 localStorage（讀寫都丟錯）時頁面照常開啟、配色仍可切換、沒有頁面錯誤；存了奇怪的值時回到自動'), async ({ page }) => {
    const errors = watchErrors(page)
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('denied', 'SecurityError')
        },
      })
    })
    await page.goto(`${SESSION_VIEWER}/?sample`)
    const btn = page.locator('[data-theme-toggle]')
    await expect(btn).toHaveText('配色：自動')
    await btn.click()
    await expect(btn).toHaveText('配色：淺色')
    expect(errors).toEqual([])

    const ctx = await page.context().browser()!.newContext()
    const p3 = await ctx.newPage()
    await p3.goto(SESSION_VIEWER)
    await p3.evaluate(() => localStorage.setItem('session-viewer:theme', 'purple'))
    await p3.goto(`${SESSION_VIEWER}/?sample`)
    await expect(p3.locator('[data-theme-toggle]')).toHaveText('配色：自動')
    await ctx.close()
  })

  test('紀錄裡的 HTML 不會執行，去識別化的值有標示', about('使用者訊息與要求中的 script、img onerror 以文字顯示、不執行也不產生元素；<email>、~、<tmp>、GH_TOKEN=<redacted> 以 .rd 標示並在滑過時說明類別'), async ({ page }) => {
    const errors = watchErrors(page)
    await openFixture(page)
    const bubble = page.locator('#turn-2 ~ [data-item="user"]').first()
    await expect(bubble).toContainText('<script>window.__xss=1</script><img src=x onerror="window.__xss=2">')
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
    await expect(page.locator('[data-conversation] script, [data-conversation] img[src="x"], [data-overview] img')).toHaveCount(0)
    const rd = (title: string) => page.locator(`[data-conversation] .rd[title="${title}"]`)
    await expect(rd('已去識別化：email')).toHaveText('<email>')
    await expect(rd('已去識別化：家目錄')).toHaveText('~')
    await expect(rd('已去識別化：暫存目錄')).toHaveText('<tmp>')
    await expect(rd('已去識別化：token')).toHaveText('GH_TOKEN=<redacted>')
    await bubble.scrollIntoViewIfNeeded()
    await snap(page, 'HTML 跳脫與去識別化標示')
    expect(errors).toEqual([])
  })

  test('不會對外發出請求', about('開啟範例、本機檔案與搜尋、抽屜的過程中，只會請求檢視器本身與 Google Fonts，不會把紀錄送到其他網站'), async ({ page }) => {
    const foreign: string[] = []
    page.on('request', (r) => {
      const u = new URL(r.url())
      if (u.protocol === 'data:' || u.protocol === 'blob:') return
      if (u.origin === SESSION_VIEWER || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return
      foreign.push(r.url())
    })
    await page.goto(`${SESSION_VIEWER}/?sample`)
    await page.locator('[data-search]').fill('contrast')
    await page.locator('#agent-2 [data-open-drawer]').click()
    await page.keyboard.press('Escape')
    await openFixture(page)
    await page.locator('[data-search]').fill('token')
    expect(foreign).toEqual([])
  })

  test('鍵盤與無障礙語意', about('目錄 nav、顯示 radiogroup、圖示按鈕都有可讀名稱；radio 可用方向鍵切換；在搜尋框內輸入 / 不會被攔截'), async ({ page }) => {
    await openFixture(page)
    await expect(page.getByRole('navigation', { name: '目錄與篩選' })).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: '顯示內容' })).toBeVisible()
    await expect(page.getByRole('button', { name: /配色：自動（按一下切換）/ })).toBeVisible()
    const all = page.getByRole('radio', { name: '全部' })
    await all.focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('radio', { name: '只看對話' })).toBeChecked()
    await page.getByRole('radio', { name: '全部' }).check()
    const search = page.locator('[data-search]')
    await search.click()
    await page.keyboard.type('a/b')
    await expect(search).toHaveValue('a/b')
  })

  test('code 區塊的複製按鈕', about('按下指令區塊的「複製」會把內容寫入剪貼簿並顯示「已複製」'), async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: SESSION_VIEWER })
    await openFixture(page)
    const t = tool(page, '輸出剛好二十行')
    await t.locator('.tsum').click()
    const copy = t.getByRole('button', { name: '複製指令' })
    await copy.click()
    await expect(copy).toHaveText('已複製')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('seq 1 20')
  })

  test('export-session.mjs 匯出的 session.json 能直接開啟且已去識別化', about('以合成的 CLAUDE_CONFIG_DIR 實際執行 docs/sessions/export-session.mjs，產出的 session.json 不含家目錄、git email、token、暫存路徑，檢視器開啟後要求、agent、SendMessage、回報與截斷提示都正確'), async ({ page }, testInfo) => {
    const errors = watchErrors(page)
    const cfg = testInfo.outputPath('claude-config')
    const out = testInfo.outputPath('export-out')
    const projectDir = path.join(cfg, 'projects', repoRoot.replace(/[^a-zA-Z0-9]/g, '-'))
    const sid = 'qa1e2e00-0000-4000-8000-000000000001'
    fs.mkdirSync(path.join(projectDir, sid, 'subagents'), { recursive: true })

    const home = os.homedir()
    let email = ''
    try {
      email = execFileSync('git', ['config', 'user.email'], { cwd: repoRoot, encoding: 'utf8' }).trim()
    } catch {}
    // 執行時才組出來的假祕密，不寫成字面值
    const fakeGh = 'ghp' + '_' + 'Q'.repeat(36)
    const fakeAnt = 'sk' + '-ant-' + 'qa'.repeat(12)
    const fakeKey = 'qa-secret-' + 'z'.repeat(12)
    const tmpPath = '/private/tmp/claude-501/-qa-project/12345678-1234-1234-1234-123456789abc'
    const leaks = [home, fakeGh, fakeAnt, fakeKey, tmpPath, 'qa.person@example.org', ...(email ? [email] : [])]

    const T = (hm: string) => new Date(`2026-12-20T${hm}:00`).toISOString()
    const user = (hm: string, content: unknown, extra: object = {}) => ({ type: 'user', timestamp: T(hm), gitBranch: 'main', version: '9.9.9', message: { role: 'user', content }, ...extra })
    const asst = (hm: string, content: unknown[]) => ({ type: 'assistant', timestamp: T(hm), gitBranch: 'main', message: { role: 'assistant', content } })
    const use = (id: string, name: string, input: object) => ({ type: 'tool_use', id, name, input })
    const res = (hm: string, id: string, content: unknown, extra: object = {}) => user(hm, [{ type: 'tool_result', tool_use_id: id, content, ...extra }])
    const records = [
      user('10:00', `請看 ${home}/secret-project，作者 qa.person@example.org${email ? ` 與 ${email}` : ''}`),
      asst('10:01', [{ type: 'text', text: '好的。' }, { type: 'thinking', thinking: 'QA-THINKING-不該出現' }]),
      asst('10:01', [use('t1', 'Bash', { command: `cat ${home}/.config/app/env`, description: '讀設定' })]),
      res('10:02', 't1', `GH=${fakeGh}\nANTHROPIC=${fakeAnt}\nAPI_KEY=${fakeKey}\nout=${tmpPath}/x.png\n` + 'x'.repeat(2500)),
      asst('10:03', [use('t2', 'Agent', { description: 'QA 子任務', subagent_type: 'qa', prompt: `請在 ${home}/repo 跑測試`, run_in_background: true })]),
      { ...res('10:03', 't2', 'Async agent launched'), toolUseResult: { isAsync: true, agentId: 'qaagent0001' } },
      asst('10:05', [use('t3', 'SendMessage', { to: 'qaagent0001', summary: '補充', message: '也跑 lint' })]),
      res('10:05', 't3', 'sent'),
      user('10:10', 'report', { origin: { kind: 'peer', from: 'qaagent0001', handback: true, handbackReportText: '測試通過' } }),
      user('10:20', '第二個要求'),
    ]
    const agentRecords = [
      user('10:03', `請在 ${home}/repo 跑測試`),
      asst('10:04', [{ type: 'text', text: '開始' }, use('a1', 'Read', { file_path: `${home}/repo/a.ts` })]),
      res('10:04', 'a1', 'ok'),
      user('10:05', 'The coordinator sent a message while you were working:\n也跑 lint', { origin: { kind: 'coordinator' } }),
      asst('10:10', [use('a2', 'SubagentHandback', { message: '測試通過' })]),
    ]
    const jsonl = (rs: unknown[]) => rs.map((r) => JSON.stringify(r)).join('\n') + '\n'
    fs.writeFileSync(path.join(projectDir, `${sid}.jsonl`), jsonl(records))
    fs.writeFileSync(path.join(projectDir, sid, 'subagents', 'agent-qaagent0001.jsonl'), jsonl(agentRecords))
    fs.writeFileSync(path.join(projectDir, sid, 'subagents', 'agent-qaagent0001.meta.json'), JSON.stringify({ toolUseId: 't2', description: 'QA 子任務', agentType: 'qa', finished: true }))

    execFileSync('node', [path.join(repoRoot, 'docs/sessions/export-session.mjs'), sid.slice(0, 8), '--out', out, '--title', 'qa-e2e'], {
      cwd: repoRoot,
      env: { ...process.env, CLAUDE_CONFIG_DIR: cfg },
      encoding: 'utf8',
    })
    const dirs = fs.readdirSync(out)
    expect(dirs).toHaveLength(1)
    const dir = path.join(out, dirs[0])
    const jsonText = fs.readFileSync(path.join(dir, 'session.json'), 'utf8')
    for (const f of [path.join(dir, 'session.json'), path.join(dir, 'README.md'), ...fs.readdirSync(path.join(dir, 'agents')).map((f) => path.join(dir, 'agents', f))]) {
      const text = fs.readFileSync(f, 'utf8')
      for (const leak of leaks) expect(text, `${path.basename(f)} 含有未去識別化的值`).not.toContain(leak)
      expect(text).not.toContain('QA-THINKING-不該出現')
    }
    expect(jsonText).toContain('<redacted>')
    expect(jsonText).toContain('<email>')
    expect(jsonText).toContain('<tmp>')

    await openJson(page, jsonText)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('qa-e2e')
    await expect(page.locator('[data-stat="turns"] .stat-n')).toHaveText('2')
    await expect(page.locator('[data-stat="agents"] .stat-n')).toHaveText('1')
    await expect(page.locator('[data-warnings]')).toHaveCount(0)
    const card = page.locator('#agent-1')
    await expect(card).toContainText('QA 子任務')
    await expect(card.locator('[data-thread="message"]')).toContainText('也跑 lint')
    await expect(card.locator('[data-thread="report"]')).toContainText('測試通過')
    const bash = tool(page, '讀設定')
    await bash.locator('.tsum').click()
    await expect(bash.locator('[data-truncated]')).toContainText('原長')
    await expect(bash.locator('.rd[title="已去識別化：家目錄"]').first()).toHaveText('~')
    await expect(page.locator('body')).not.toContainText(home)
    await snap(page, '開啟匯出的 session.json')
    await card.locator('[data-open-drawer]').click()
    await expect(page.getByRole('dialog').locator('[data-step="message"]')).toContainText('也跑 lint')
    expect(errors).toEqual([])
  })

  test('commit 的檔案不含本機路徑、email 或 token', about('掃描 session-viewer 原始碼與測試、docs/sessions、e2e 的 fixture 與 session-viewer spec：不含目前使用者的家目錄、git email、/Users/<名稱>/、GitHub／Anthropic／AWS token 或私鑰'), async () => {
    const home = os.homedir()
    let email = ''
    try {
      email = execFileSync('git', ['config', 'user.email'], { cwd: repoRoot, encoding: 'utf8' }).trim()
    } catch {}
    const roots = ['session-viewer/src', 'session-viewer/tests', 'session-viewer/README.md', 'session-viewer/index.html', 'docs/sessions', 'e2e/fixtures']
    const files: string[] = []
    const walk = (p: string) => {
      if (!fs.existsSync(p)) return
      if (fs.statSync(p).isDirectory()) {
        for (const f of fs.readdirSync(p)) if (f !== 'node_modules') walk(path.join(p, f))
      } else files.push(p)
    }
    for (const r of roots) walk(path.join(repoRoot, r))
    for (const f of fs.readdirSync(path.join(repoRoot, 'e2e/tests'))) if (f.startsWith('session-viewer')) files.push(path.join(repoRoot, 'e2e/tests', f))
    expect(files.length).toBeGreaterThan(20)
    const patterns: RegExp[] = [
      /\/Users\/[a-z][\w.-]+\//,
      /\/home\/(?!runner\b)[a-z][\w.-]+\//,
      /\bgh[pousr]_[A-Za-z0-9]{20,}/,
      /\bgithub_pat_\w{10,}/,
      /\bsk-ant-[\w-]{10,}/,
      /\bAKIA[0-9A-Z]{16}\b/,
      /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    ]
    const allowedEmails = new Set(['noreply@anthropic.com', 'git@github.com'])
    const problems: string[] = []
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8')
      const rel = path.relative(repoRoot, f)
      if (text.includes(home)) problems.push(`${rel}: 家目錄`)
      if (email && text.toLowerCase().includes(email.toLowerCase())) problems.push(`${rel}: git email`)
      for (const re of patterns) if (re.test(text)) problems.push(`${rel}: ${re}`)
      for (const m of text.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g)) {
        // example.com／example.org 是保留給範例的網域
        if (!allowedEmails.has(m[0].toLowerCase()) && !/@example\.(com|org)$/i.test(m[0])) problems.push(`${rel}: email ${m[0]}`)
      }
    }
    expect(problems).toEqual([])
  })

  test('設計稿對照截圖', about('以 1440 寬擷取對應設計稿四張畫板的畫面：淺色總覽、agent 抽屜、深色搜尋與長輸出、元件狀態（含失敗卡片的上一段範例），供目視比對'), async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto(`${SESSION_VIEWER}/?sample`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('儀表板加入深色模式切換')
    await snap(page, '1 淺色總覽')
    await page.screenshot({ path: testInfo().outputPath('1-main.png'), fullPage: true })
    await page.locator('#agent-2 [data-open-drawer]').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await snap(page, '2 agent 抽屜')
    await page.screenshot({ path: testInfo().outputPath('2-drawer.png') })
    await page.keyboard.press('Escape')

    await page.locator('[data-theme-toggle]').click()
    await page.locator('[data-theme-toggle]').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.locator('[data-search]').fill('contrast')
    await expect(page.locator('[data-search-status]')).toContainText('個符合')
    await snap(page, '3 深色搜尋')
    await page.screenshot({ path: testInfo().outputPath('3-dark.png') })

    await page.goto(`${SESSION_VIEWER}/?sample=8a41d0e2`)
    await expect(page.locator('[data-stat="agents"]')).toContainText('失敗')
    await snap(page, '4 元件狀態（深色）')
    await page.screenshot({ path: testInfo().outputPath('4-states-dark.png'), fullPage: true })
    await page.locator('[data-theme-toggle]').click()
    await page.locator('[data-theme-toggle]').click()
    await snap(page, '4 元件狀態（淺色）')
    await page.screenshot({ path: testInfo().outputPath('4-states-light.png'), fullPage: true })
  })
})

const testInfo = () => test.info()
