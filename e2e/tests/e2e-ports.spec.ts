import { test, expect } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { about, snap } from './helpers'

// e2e 的 dev server 埠號（urls.ts 的 E2E_*_PORT）與 Vite --strictPort 的行為。
// 這些測試另外啟動自己的 process，用 OS 分配的空埠，不碰 webServer 正在用的埠。

const e2eDir = fileURLToPath(new URL('..', import.meta.url))

/** A TCP port that is free right now (picked by the OS). */
async function freePort(): Promise<number> {
  const probe = createServer()
  await new Promise<void>((resolve, reject) => probe.once('error', reject).listen(0, '127.0.0.1', resolve))
  const { port } = probe.address() as { port: number }
  await new Promise<void>((resolve) => probe.close(() => resolve()))
  return port
}

/** Occupies `port` on both IPv4 and IPv6 loopback (whichever "localhost" resolves to); connections are dropped. */
async function occupy(port: number): Promise<Server[]> {
  const servers: Server[] = []
  for (const host of ['127.0.0.1', '::1']) {
    const server = createServer((socket) => socket.destroy())
    const ok = await new Promise<boolean>((resolve) => {
      server.once('error', () => resolve(false)).listen(port, host, () => resolve(true))
    })
    if (ok) servers.push(server)
  }
  expect(servers.length, `could not occupy port ${port}`).toBeGreaterThan(0)
  return servers
}

/** Runs a command; resolves with exit code and output once it exits (or rejects after `ms`). */
function run(command: string, args: string[], opts: { cwd: string; env?: NodeJS.ProcessEnv }, ms = 30_000) {
  return new Promise<{ code: number | null; output: string }>((resolve, reject) => {
    const child = spawn(command, args, { cwd: opts.cwd, env: { ...process.env, ...opts.env }, detached: true })
    let output = ''
    child.stdout.on('data', (d) => (output += d))
    child.stderr.on('data', (d) => (output += d))
    const timer = setTimeout(() => {
      killTree(child)
      reject(new Error(`${command} ${args.join(' ')} did not exit within ${ms} ms\n${output}`))
    }, ms)
    child.on('exit', (code) => {
      clearTimeout(timer)
      resolve({ code, output })
    })
  })
}

function killTree(child: ChildProcess) {
  if (child.pid === undefined || child.exitCode !== null) return
  try {
    process.kill(-child.pid, 'SIGTERM') // detached: the whole group (npm → vite)
  } catch {
    child.kill('SIGTERM')
  }
}

/** Value of `name` exported from urls.ts when it is loaded with `env`. */
async function urlsWith(env: NodeJS.ProcessEnv, name: string) {
  const script = `import(${JSON.stringify('./urls.ts')}).then((m) => console.log(m[${JSON.stringify(name)}]))`
  return run(process.execPath, ['--experimental-strip-types', '--no-warnings', '-e', script], { cwd: e2eDir, env }, 15_000)
}

test('正面：E2E_*_PORT 換掉所有網址的埠號，未設定時維持預設值', about('以子 process 載入 urls.ts：設定 E2E_MOCK_SENTRY_PORT、E2E_MOCK_SENTRY_CLIENT_PORT、E2E_HUARONGDAO_PORT、E2E_STOREFRONT_PORT、E2E_SESSION_VIEWER_PORT 後，各網址都換成指定埠號；不設定（或設成空字串）時仍是 3001／5173／5174／5175／5176。（只呼叫 node，沒有畫面）'), async () => {
  const unset = {
    E2E_MOCK_SENTRY_PORT: '',
    E2E_MOCK_SENTRY_CLIENT_PORT: '',
    E2E_HUARONGDAO_PORT: '',
    E2E_STOREFRONT_PORT: '',
    E2E_SESSION_VIEWER_PORT: '',
  }
  const defaults: Record<string, string> = {
    MOCK_SENTRY_API: 'http://localhost:3001',
    MOCK_SENTRY_UI: 'http://localhost:5173',
    HUARONGDAO: 'http://localhost:5174',
    STOREFRONT: 'http://localhost:5175',
    SESSION_VIEWER: 'http://localhost:5176',
  }
  for (const [name, url] of Object.entries(defaults)) {
    const { code, output } = await urlsWith(unset, name)
    expect(code, output).toBe(0)
    expect(output.trim()).toBe(url)
  }

  const overridden = {
    E2E_MOCK_SENTRY_PORT: '3911',
    E2E_MOCK_SENTRY_CLIENT_PORT: '5911',
    E2E_HUARONGDAO_PORT: '5912',
    E2E_STOREFRONT_PORT: '5913',
    E2E_SESSION_VIEWER_PORT: '5914',
  }
  const expected: Record<string, string> = {
    MOCK_SENTRY_API: 'http://localhost:3911',
    MOCK_SENTRY_UI: 'http://localhost:5911',
    HUARONGDAO: 'http://localhost:5912',
    STOREFRONT: 'http://localhost:5913',
    SESSION_VIEWER: 'http://localhost:5914',
  }
  for (const [name, url] of Object.entries(expected)) {
    const { code, output } = await urlsWith(overridden, name)
    expect(code, output).toBe(0)
    expect(output.trim()).toBe(url)
  }
})

test('反面：E2E_*_PORT 不是 1–65535 的整數時直接報錯，不會退回預設埠', about('以子 process 載入 urls.ts，E2E_STOREFRONT_PORT 設成 abc、0、70000、51.5 時都以非 0 結束並說明哪個變數錯了，而不是悄悄改用 5175。（只呼叫 node，沒有畫面）'), async () => {
  for (const bad of ['abc', '0', '70000', '51.5']) {
    const { code, output } = await urlsWith({ E2E_STOREFRONT_PORT: bad }, 'STOREFRONT')
    expect(code, `E2E_STOREFRONT_PORT=${bad}\n${output}`).not.toBe(0)
    expect(output).toContain('E2E_STOREFRONT_PORT 必須是 1–65535 的整數埠號')
    expect(output).not.toContain('http://localhost:5175')
  }
})

// Vite 8 只允許同一個專案目錄跑一個 dev process（node_modules/.vite/lock），套件的 webServer 已經在跑 storefront，
// 所以這裡用同一個 vite 執行檔在暫存資料夾起一個最小專案，旗標與 webServer 相同（--port <埠> --strictPort）。
const viteBin = fileURLToPath(new URL('../../storefront/node_modules/vite/bin/vite.js', import.meta.url))

function tempViteRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'e2e-strictport-'))
  writeFileSync(join(root, 'index.html'), '<!doctype html><title>strictPort</title><h1 id="marker">strictPort OK</h1>')
  return root
}

const viteArgs = (port: number) => [viteBin, '--port', String(port), '--strictPort', '--clearScreen', 'false']

test('正面：Vite 以 --strictPort 在指定的空埠啟動', about('用 webServer 同樣的旗標（--port <埠> --strictPort）在 OS 分配的空埠啟動 Vite，頁面就在該埠開得起來（Vite 沒有換到別的埠）。'), async ({ page }) => {
  const root = tempViteRoot()
  const port = await freePort()
  const child = spawn(process.execPath, viteArgs(port), { cwd: root, detached: true })
  let output = ''
  child.stdout!.on('data', (d) => (output += d))
  child.stderr!.on('data', (d) => (output += d))
  try {
    const up = async () => (await page.request.get(`http://localhost:${port}/`, { timeout: 2_000 }).catch(() => null))?.ok() ?? false
    await expect.poll(up, { timeout: 30_000, message: `vite did not start on ${port}:\n${output}` }).toBe(true)
    await page.goto(`http://localhost:${port}/`)
    await expect(page.locator('#marker')).toHaveText('strictPort OK')
    await snap(page, 'strictPort 指定埠上的 Vite')
  } finally {
    killTree(child)
    rmSync(root, { recursive: true, force: true })
  }
})

test('反面：指定的埠被佔用時 Vite 直接失敗，不會改用別的埠', about('先用一個假的 TCP listener 佔住 OS 分配的埠（IPv4 與 IPv6 loopback 都佔），再以 --port <埠> --strictPort 啟動 Vite：process 以非 0 結束並印出「Port <埠> is already in use」，也沒有在其他埠開起來。（只啟動 process，沒有畫面）'), async () => {
  const root = tempViteRoot()
  const port = await freePort()
  const blockers = await occupy(port)
  try {
    const { code, output } = await run(process.execPath, viteArgs(port), { cwd: root })
    expect(code, output).not.toBe(0)
    expect(output).toContain(`Port ${port} is already in use`)
    expect(output).not.toContain('Local:')
  } finally {
    await Promise.all(blockers.map((s) => new Promise<void>((resolve) => s.close(() => resolve()))))
    rmSync(root, { recursive: true, force: true })
  }
})
