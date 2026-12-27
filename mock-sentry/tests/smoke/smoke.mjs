// Smoke test for the production build: starts `npm start` (Express serving dist/) on a free port and
// checks the viewer, an SPA route and /api/stats answer. Run after `npm run build`: npm run test:smoke
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
if (!existsSync(join(root, 'dist/index.html'))) {
  console.error('smoke: dist/ is missing, run `npm run build` first')
  process.exit(1)
}

const port =
  Number(process.env.SMOKE_PORT) ||
  (await new Promise((resolve) => {
    const s = createServer().listen(0, () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  }))
const base = `http://127.0.0.1:${port}`
const dataDir = mkdtempSync(join(tmpdir(), 'mock-sentry-smoke-'))
const server = spawn('npm', ['start'], {
  cwd: root,
  env: { ...process.env, PORT: String(port), MOCK_SENTRY_DATA_DIR: dataDir },
  stdio: ['ignore', 'inherit', 'inherit'],
  detached: process.platform !== 'win32',
  shell: process.platform === 'win32',
})

async function stop() {
  const exited = server.exitCode != null ? Promise.resolve() : new Promise((resolve) => server.once('exit', resolve))
  try {
    if (process.platform === 'win32') server.kill()
    else process.kill(-server.pid, 'SIGTERM') // npm and the node it started
  } catch {
    /* already gone */
  }
  // the server writes its snapshot on SIGTERM; remove the data dir only after it is done
  await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))])
  rmSync(dataDir, { recursive: true, force: true })
}

const checks = []
async function check(name, fn) {
  try {
    await fn()
    checks.push(`ok   ${name}`)
  } catch (err) {
    checks.push(`FAIL ${name}: ${err.message}`)
  }
}
const assert = (cond, message) => {
  if (!cond) throw new Error(message)
}

try {
  const deadline = Date.now() + 15_000
  for (;;) {
    const res = await fetch(`${base}/api/health`).catch(() => null)
    if (res?.ok) break
    if (Date.now() > deadline || server.exitCode != null) throw new Error('server did not start')
    await new Promise((r) => setTimeout(r, 200))
  }

  await check('GET / serves the viewer', async () => {
    const res = await fetch(`${base}/`)
    const html = await res.text()
    assert(res.status === 200, `status ${res.status}`)
    assert(/<div id="app">/.test(html) && /<script[^>]+src=/.test(html), 'not the built index.html')
  })
  await check('GET /issues/abc falls back to index.html', async () => {
    const res = await fetch(`${base}/issues/abc`)
    assert(res.status === 200 && /<div id="app">/.test(await res.text()), `status ${res.status}`)
  })
  await check('GET /api/stats answers JSON', async () => {
    const res = await fetch(`${base}/api/stats`)
    const stats = await res.json()
    assert(res.status === 200, `status ${res.status}`)
    assert(stats.eventCount === 0 && Array.isArray(stats.timeline) && stats.timeline.length === 30, JSON.stringify(stats).slice(0, 200))
  })
  await check('POST /api/1/store is ingested', async () => {
    await fetch(`${base}/api/1/store`, { method: 'POST', body: JSON.stringify({ message: 'smoke', level: 'info' }) })
    const stats = await (await fetch(`${base}/api/stats`)).json()
    assert(stats.eventCount === 1, `eventCount ${stats.eventCount}`)
  })
} catch (err) {
  checks.push(`FAIL startup: ${err.message}`)
} finally {
  await stop()
}

console.log(checks.join('\n'))
process.exit(checks.some((c) => c.startsWith('FAIL')) ? 1 : 0)
