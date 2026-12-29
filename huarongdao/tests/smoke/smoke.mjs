// 建置後的 smoke test：以 `vite preview` 在空閒埠啟動 dist/，確認首頁、JS／CSS 資源、config.js 與 favicon 都能取得，
// 並檢查 dist/ 裡沒有本機路徑、token、email 等不該公開的字串。先 `npm run build`：npm run test:smoke
// 子路徑版：建置與 smoke 都設同一個 VITE_BASE（如 VITE_BASE=/huarongdao/），會改在該路徑下檢查，
// 並確認 index.html 沒有引用根目錄的資源（部署在子路徑時那些網址會 404）。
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
// vite.config.ts 用同一個 VITE_BASE，vite preview 也會在這個路徑下提供檔案
const prefix = `/${(process.env.VITE_BASE || '/').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/')
const base = `http://127.0.0.1:${port}${prefix.replace(/\/$/, '')}`
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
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
  await check(`GET ${prefix} 回傳建置後的 index.html`, async () => {
    const res = await fetch(`${base}/`)
    html = await res.text()
    assert(res.status === 200, `status ${res.status}`)
    assert(/<div id="app">/.test(html), '沒有 #app')
    assert(/<title>華容道<\/title>/.test(html), '標題不對')
  })
  await check(`JS 與 CSS 資源都在 ${prefix}assets/ 底下且能取得`, async () => {
    const assets = [...html.matchAll(new RegExp(`(?:src|href)="${esc(prefix)}(assets/[^"]+)"`, 'g'))].map((m) => m[1])
    assert(assets.some((a) => a.endsWith('.js')) && assets.some((a) => a.endsWith('.css')), `找不到資源：${assets}`)
    for (const a of assets) {
      const res = await fetch(`${base}/${a}`)
      assert(res.status === 200, `${a} status ${res.status}`)
    }
  })
  await check(`index.html 的本站網址都在 ${prefix} 底下`, async () => {
    const local = [...html.matchAll(/(?:src|href)="(\/[^/"][^"]*)"/g)].map((m) => m[1])
    assert(local.length > 0, '找不到本站網址')
    const outside = local.filter((u) => !u.startsWith(prefix))
    assert(outside.length === 0, `不在 ${prefix} 底下：${outside}`)
  })
  await check(`GET ${prefix}config.js 提供執行期設定`, async () => {
    const res = await fetch(`${base}/config.js`)
    assert(res.status === 200 && /__HUARONGDAO_CONFIG__/.test(await res.text()), `status ${res.status}`)
  })
  await check('JS bundle 含有過關橫幅與無障礙屬性', async () => {
    const js = [...html.matchAll(new RegExp(`src="${esc(prefix)}(assets/[^"]+\\.js)"`, 'g'))].map((m) => m[1])
    assert(js.length > 0, '找不到 JS')
    const code = (await Promise.all(js.map((a) => fetch(`${base}/${a}`).then((r) => r.text())))).join('')
    for (const s of ['再玩一次', 'play-again', 'aria-pressed', '把曹操移到底部的出口即過關']) assert(code.includes(s), `bundle 沒有 ${s}`)
  })
  await check(`GET ${prefix}favicon.svg`, async () => {
    const res = await fetch(`${base}/favicon.svg`)
    assert(res.status === 200, `status ${res.status}`)
  })
  await check('dist/ 沒有本機路徑、token 或 email', async () => {
    const files = []
    const walk = (d) => readdirSync(d).forEach((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : files.push(join(d, f))))
    walk(dist)
    const secret = /\/Users\/|\/home\/[a-z]|\/private\/tmp|ghp_[A-Za-z0-9]{10}|sk-ant-|github_pat_/
    const email = /[A-Za-z0-9._%+-]+@(?!anthropic\.com)[A-Za-z0-9-]+\.[A-Za-z]{2,}/
    for (const f of files) {
      const text = readFileSync(f, 'utf8')
      // .map 的 sourcesContent 是套件原始碼（註解裡有範例 email、/home/... 路徑），只檢查 sources 有沒有帶出本機路徑
      const m = f.endsWith('.map')
        ? JSON.parse(text).sources.join('\n').match(secret)
        : text.match(secret) || text.match(email)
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
