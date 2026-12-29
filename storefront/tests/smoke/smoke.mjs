// 建置後的 smoke test：以 `vite preview` 在空閒埠啟動 dist/，確認首頁、SPA 路由、JS／CSS 資源與 config.js 都能取得，
// 且 bundle 含這次的介面（付款失敗提示、購物車表頭、加入購物車提示）。先 `npm run build`：npm run test:smoke
// 子路徑版：建置與 smoke 都設同一個 VITE_BASE（如 VITE_BASE=/storefront/），會改在該路徑下檢查。
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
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
    assert(/<title>Storefront<\/title>/.test(html), '標題不對')
  })
  let js = ''
  await check(`JS 與 CSS 資源都在 ${prefix}assets/ 底下且能取得`, async () => {
    const assets = [...html.matchAll(new RegExp(`(?:src|href)="${esc(prefix)}(assets/[^"]+)"`, 'g'))].map((m) => m[1])
    assert(assets.some((a) => a.endsWith('.js')) && assets.some((a) => a.endsWith('.css')), `找不到資源：${assets}`)
    for (const a of assets) {
      const res = await fetch(`${base}/${a}`)
      assert(res.status === 200, `${a} status ${res.status}`)
      if (a.endsWith('.js')) js += await res.text()
    }
  })
  await check('bundle 含加入購物車提示的 live region', async () => {
    assert(js.includes('已加入購物車：') && js.includes('toast-region'), '找不到加入購物車提示')
  })
  await check('分頁的 chunk 含購物車表頭、付款失敗提示與數量錯誤提示', async () => {
    // 路由的分頁是動態 import（`./CartView-<hash>.js`），和 index 放在同一個 assets/
    const chunks = [...js.matchAll(/\.\/([\w-]+\.js)/g)].map((m) => `assets/${m[1]}`)
    assert(chunks.length > 0, '找不到分頁的 chunk')
    let all = ''
    for (const c of new Set(chunks)) all += await (await fetch(`${base}/${c}`)).text()
    assert(all.includes('小計') && all.includes('的數量'), '找不到購物車表頭／數量 label')
    assert(all.includes('購物車內容已保留') && /role[:=]["'`]alert/.test(all), '找不到付款失敗提示')
    assert(all.includes('請輸入 1 以上的整數') && all.includes('qty-error'), '找不到詳情頁的數量錯誤提示')
  })
  await check(`GET ${prefix}config.js（執行期設定）`, async () => {
    const res = await fetch(`${base}/config.js`)
    assert(res.status === 200 && /__STOREFRONT_CONFIG__/.test(await res.text()), `status ${res.status}`)
  })
  for (const path of ['cart', 'checkout', 'products/mug']) {
    await check(`GET ${prefix}${path} 回傳 SPA 首頁`, async () => {
      const res = await fetch(`${base}/${path}`)
      assert(res.status === 200 && /<div id="app">/.test(await res.text()), `status ${res.status}`)
    })
  }
  await check('dist/index.html 沒有本機路徑', async () => {
    assert(!/\/Users\/|\/home\/[a-z]/.test(readFileSync(join(dist, 'index.html'), 'utf8')), '含本機路徑')
  })
} catch (err) {
  checks.push(`FAIL startup: ${err.message}`)
} finally {
  stop()
}

console.log(checks.join('\n'))
process.exit(checks.some((c) => c.startsWith('FAIL')) ? 1 : 0)
