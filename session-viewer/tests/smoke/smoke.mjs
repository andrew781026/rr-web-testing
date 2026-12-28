// 建置後的 smoke test：以 `vite preview` 在空閒埠啟動 dist/，確認首頁、JS／CSS 資源與 favicon 都能取得，
// 並檢查 dist/ 裡沒有本機路徑、token、email 等不該公開的字串。先 `npm run build`：npm run test:smoke
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const dist = join(root, 'dist')
if (!existsSync(join(dist, 'index.html'))) {
  console.error('smoke: dist/ 不存在，請先執行 npm run build')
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
const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: root,
  stdio: ['ignore', 'inherit', 'inherit'],
  detached: process.platform !== 'win32',
  shell: process.platform === 'win32',
})
function stop() {
  try {
    if (process.platform === 'win32') server.kill()
    else process.kill(-server.pid, 'SIGTERM')
  } catch {
    /* already gone */
  }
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
    const res = await fetch(`${base}/`).catch(() => null)
    if (res?.ok) break
    if (Date.now() > deadline || server.exitCode != null) throw new Error('preview server 沒有啟動')
    await new Promise((r) => setTimeout(r, 200))
  }

  let html = ''
  await check('GET / 回傳建置後的 index.html', async () => {
    const res = await fetch(`${base}/`)
    html = await res.text()
    assert(res.status === 200, `status ${res.status}`)
    assert(/<div id="app">/.test(html), '沒有 #app')
    assert(/<title>Session 紀錄檢視器<\/title>/.test(html), '標題不對')
  })
  await check('JS 與 CSS 資源都能取得', async () => {
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1])
    assert(assets.some((a) => a.endsWith('.js')) && assets.some((a) => a.endsWith('.css')), `找不到資源：${assets}`)
    for (const a of assets) {
      const res = await fetch(base + a)
      assert(res.status === 200, `${a} status ${res.status}`)
    }
  })
  await check('GET /?sample 也回傳首頁', async () => {
    const res = await fetch(`${base}/?sample`)
    assert(res.status === 200 && /<div id="app">/.test(await res.text()), `status ${res.status}`)
  })
  await check('GET /favicon.svg', async () => {
    const res = await fetch(`${base}/favicon.svg`)
    assert(res.status === 200, `status ${res.status}`)
  })
  await check('dist/ 沒有本機路徑、token 或 email', async () => {
    const files = []
    const walk = (d) => readdirSync(d).forEach((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : files.push(join(d, f))))
    walk(dist)
    const bad = /\/Users\/|\/home\/[a-z]|\/private\/tmp|ghp_[A-Za-z0-9]{10}|sk-ant-|github_pat_|[A-Za-z0-9._%+-]+@(?!anthropic\.com)[A-Za-z0-9-]+\.[A-Za-z]{2,}/
    for (const f of files) {
      const m = readFileSync(f, 'utf8').match(bad)
      assert(!m, `${f} 含有 ${m?.[0]}`)
    }
  })
} catch (err) {
  checks.push(`FAIL startup: ${err.message}`)
} finally {
  stop()
}

console.log(checks.join('\n'))
process.exit(checks.some((c) => c.startsWith('FAIL')) ? 1 : 0)
