import { test, expect } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { HUARONGDAO, MOCK_SENTRY_API, MOCK_SENTRY_UI } from '../urls'
import { about, clearEvents, waitForApi, waitForEvent } from './helpers'

interface StoredLog {
  level: string
  message: string
  attributes: Record<string, unknown>
}

test.beforeEach(async ({ request }) => {
  await clearEvents(request)
})

test('Sentry.logger 送出的日誌出現在日誌頁，並可依等級篩選', about('在華容道移動與嘗試無效移動後關閉分頁，確認日誌頁列出 info 與 warn 日誌、屬性正確，並可依等級只顯示 warn。'), async ({ context, request }) => {
  const game = await context.newPage()
  await game.goto(HUARONGDAO)
  await game.locator('[data-piece="soldier3"]').click()
  await game.keyboard.press('ArrowRight')
  await game.locator('[data-piece="caocao"]').click()
  await game.keyboard.press('ArrowUp') // blocked: a warn log
  // logs are batched; hiding the page flushes them
  await game.close({ runBeforeUnload: true })

  const logs = await waitForApi(
    request,
    '/api/logs',
    (all: StoredLog[]) => (all.some((l) => l.level === 'warn') && all.some((l) => l.message === '兵 往 right 移動') ? all : undefined),
    'game logs never reached mock-sentry',
  )
  const moved = logs.find((l) => l.message === '兵 往 right 移動')!
  expect(moved.level).toBe('info')
  expect(moved.attributes).toMatchObject({ category: 'game.move', piece: 'soldier3', dir: 'right' })

  const page = await context.newPage()
  await page.goto(`${MOCK_SENTRY_UI}/logs`)
  const rows = page.locator('.logs-table tbody tr')
  await expect(rows.filter({ hasText: '兵 往 right 移動' })).toBeVisible()
  await page.getByLabel('等級').selectOption('warn')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('曹操 無法往 up 移動')
})

test('匯出 API 以 JSON 檔下載事件、日誌與全部資料', about('送出一筆事件後呼叫匯出 API，確認以附件形式回傳 JSON，事件包含原始 payload，全部匯出含事件、日誌與 replay。（只呼叫 API，沒有畫面）'), async ({ page, request }) => {
  await page.goto(HUARONGDAO)
  await page.getByRole('button', { name: '回報目前狀態' }).click()
  await waitForEvent(request, '華容道目前狀態回報')

  const res = await request.get(`${MOCK_SENTRY_API}/api/export/events`)
  expect(res.headers()['content-disposition']).toMatch(/attachment; filename="mock-sentry-events-.*\.json"/)
  const events = await res.json()
  expect(events[0]).toMatchObject({ title: '華容道目前狀態回報' })
  expect(events[0].raw).toBeTruthy() // full payload, not just the summary

  const all = await (await request.get(`${MOCK_SENTRY_API}/api/export`)).json()
  expect(all).toMatchObject({ version: 1, events: expect.any(Array), logs: expect.any(Array), replays: expect.any(Array) })
})

test('資料寫到磁碟，伺服器重啟後仍保留；清除全部也會清掉磁碟上的資料', about('另外啟動一個 mock-sentry 並送入事件，重啟後確認事件仍在；清除全部後再重啟，確認磁碟上的資料也被清掉。（只呼叫 API，沒有畫面）'), async ({ request }) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'mock-sentry-data-'))
  // a free port picked by the OS (not a fixed one), so parallel runs on one machine don't collide
  const port = await freePort()
  const api = `http://localhost:${port}/api`
  const server = fileURLToPath(new URL('../../mock-sentry/server/index.js', import.meta.url))
  let proc: ChildProcess | null = null

  let output = ''

  const healthy = async () => (await request.get(`${api}/health`, { timeout: 2_000 }).catch(() => null))?.ok() ?? false

  async function start() {
    // a leftover server on this port would answer the health check and the test would talk to stale data
    if (await healthy()) {
      throw new Error(`port ${port} already has a mock-sentry answering /api/health — a leftover process from an earlier run? Stop it (e.g. lsof -i :${port}) and re-run.`)
    }
    output = ''
    const child = spawn(process.execPath, [server], {
      env: { ...process.env, PORT: String(port), MOCK_SENTRY_DATA_DIR: dataDir },
      // stdout too, so the error message below shows everything the server printed
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    for (const stream of [child.stdout!, child.stderr!]) {
      stream.setEncoding('utf8')
      stream.on('data', (chunk: string) => { output += chunk })
    }
    proc = child
    const exited = new Promise<never>((_, reject) =>
      child.once('exit', (code, signal) => reject(new Error(`server process exited early (code=${code}, signal=${signal})`))))
    exited.catch(() => {}) // only observed through the race below
    try {
      await Promise.race([
        expect.poll(healthy, { timeout: 20_000 }).toBe(true),
        exited,
      ])
    } catch (err) {
      throw new Error(`mock-sentry on port ${port} did not become healthy (waited up to 20 s).\nserver output:\n${output || '(empty)'}\n${(err as Error).message}`)
    }
  }
  async function stop() {
    const p = proc
    if (!p || p.exitCode !== null || p.signalCode !== null) return
    const exited = new Promise<void>((resolve) => p.once('exit', () => resolve()))
    p.kill()
    const timer = setTimeout(() => p.kill('SIGKILL'), 5_000)
    await exited
    clearTimeout(timer)
  }

  // a minimal envelope with one event
  const envelope = [
    JSON.stringify({ event_id: 'a'.repeat(32) }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify({ event_id: 'a'.repeat(32), message: '持久化測試', level: 'info', timestamp: Date.now() / 1000 }),
  ].join('\n')

  try {
    await start()
    const posted = await request.post(`${api}/1/envelope`, { data: envelope })
    expect(posted.ok(), `POST envelope failed: ${posted.status()} ${await posted.text()}`).toBe(true)
    // writes are debounced by 1 s: wait until the snapshot on disk contains the event
    const storeFile = join(dataDir, 'store.json')
    await expect.poll(() => existsSync(storeFile) && readFileSync(storeFile, 'utf8').includes('持久化測試'), { timeout: 10_000 }).toBe(true)
    await stop()

    await start()
    const events: { title: string }[] = await (await request.get(`${api}/events`)).json()
    expect(events.map((e) => e.title)).toContain('持久化測試')

    await request.delete(`${api}/events`)
    await stop()
    await start()
    expect(await (await request.get(`${api}/events`)).json()).toEqual([])
  } finally {
    await stop()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

/** A TCP port that is free right now (the OS picks it; the probe server is closed before returning). */
async function freePort(): Promise<number> {
  const probe = createServer()
  await new Promise<void>((resolve, reject) => probe.once('error', reject).listen(0, resolve))
  const { port } = probe.address() as { port: number }
  await new Promise<void>((resolve) => probe.close(() => resolve()))
  return port
}
