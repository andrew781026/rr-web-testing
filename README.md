# rr-web-testing

**mock-sentry** 是一個可以在本機（或自己的主機）執行的 Sentry 替代服務：前端照常使用官方的 Sentry SDK，只要把 DSN 指向 mock-sentry，就能收到錯誤事件、Sentry Logs、Session Replay（rrweb 錄影）與 Web Vitals，並在儀表板上依 Issue 分組、搜尋篩選、即時更新、回放使用者操作。

為了有真實的資料可以看，repo 另外附了兩個會把事件送到 mock-sentry 的示範網站：

- **huarongdao**：華容道小遊戲（送到 project 1）
- **storefront**：示範電商網站（送到 project 2）

另有 **session-viewer**：檢視匯出的 Claude Code session 紀錄（主對話、subagent 與工具呼叫）。再加上 Playwright 端對端測試、介紹影片（Remotion）與部署設定，全部放在同一個 repo。

## 線上 Demo

| 網址 | 內容 |
| --- | --- |
| https://demo-sentry.andrewdeveloper.tw/mock-sentry/ | mock-sentry 儀表板 |
| https://demo-sentry.andrewdeveloper.tw/huarongdao/ | 華容道（事件送到線上的 mock-sentry） |
| https://demo-sentry.andrewdeveloper.tw/storefront/ | 示範電商網站（事件送到線上的 mock-sentry） |
| https://demo-sentry.andrewdeveloper.tw/session-viewer/ | Session 紀錄檢視器（按「看範例」或選擇本機的 `session.json`） |
| https://andrew781026.github.io/rr-web-testing/video.html | 介紹影片（`https://demo-sentry.andrewdeveloper.tw/` 會 302 轉到這裡） |

在華容道按「送出測試錯誤」或在 storefront 結帳頁按「模擬付款失敗」，就能在 mock-sentry 看到對應的 Issue、Stack Trace、Breadcrumbs 與 Session Replay。

## 架構

```mermaid
flowchart LR
  subgraph apps[示範網站]
    H[huarongdao<br/>@sentry/vue]
    S[storefront<br/>@sentry/vue]
  end
  H -- envelope --> E
  S -- envelope --> E
  subgraph ms[mock-sentry]
    E["POST /api/:projectId/envelope"] --> P[解析 envelope<br/>event / log / replay / span]
    P --> SM[source map 還原<br/>Issue 分組]
    SM --> D[(記憶體 + .data/store.json)]
    D --> API["/api/events、/api/issues、<br/>/api/replays、/api/logs、/api/vitals"]
    D --> SSE["/api/stream（SSE）"]
  end
  API --> UI[Vue 儀表板]
  SSE -- 即時更新 --> UI
```

- SDK 以 envelope 格式送出資料；mock-sentry 依 item type 分派：`event`（錯誤與訊息）、`log`（Sentry Logs）、`replay_event`／`replay_recording`（rrweb 錄影）、`transaction`／`span`（Web Vitals）。
- 錯誤事件存入前會依 source map 把 stack frame 換回原始碼位置，並以「例外類型 + 最上層 in-app frame」（或自訂 fingerprint）計算 Issue。
- 資料保存在記憶體，並持久化到 `mock-sentry/.data/store.json`，重啟後自動載回；`/api/export` 可匯出 JSON。

## 專案結構

repo 內有多個彼此獨立的 npm 專案（根目錄沒有 `package.json`，也沒有 workspace），執行 npm 指令前請先 `cd` 進對應的資料夾。

| 資料夾 | 說明 |
| --- | --- |
| [`mock-sentry/`](mock-sentry/) | 本專案主角。Vite + Vue 3（TS）儀表板搭配 Express 後端，接收並檢視 Sentry SDK 送來的資料 |
| [`huarongdao/`](huarongdao/) | Vite + Vue 3 華容道小遊戲，透過 `@sentry/vue` 送事件到 mock-sentry（project 1） |
| [`storefront/`](storefront/) | Vite + Vue 3 示範電商網站（假資料），送事件到 mock-sentry（project 2） |
| [`session-viewer/`](session-viewer/) | Vite + Vue 3「Session 紀錄檢視器」，開啟 `docs/sessions/export-session.mjs` 匯出的 `session.json`，檢視主對話、subagent 與工具呼叫 |
| [`rr-web/`](rr-web/) | Nuxt 4 應用，用 rrweb 錄製與回放操作（另有天氣元件），與 mock-sentry 無直接依賴 |
| [`e2e/`](e2e/) | Playwright 端對端測試，涵蓋 huarongdao、storefront、mock-sentry 與 session-viewer |
| [`remotion/`](remotion/) | Remotion 4 介紹影片（含 AI 口播與字幕），腳本在 [`remotion/SCRIPT.md`](remotion/SCRIPT.md) |
| [`design/`](design/) | 介面設計稿，[`design/mock-sentry/README.md`](design/mock-sentry/README.md) 列出畫板與程式的對應 |
| [`docs/`](docs/) | 文件：[`docs/deploy.md`](docs/deploy.md)（Docker 設定一覽）、`docs/sessions/`（Claude Code session 紀錄與匯出工具） |
| [`deploy/`](deploy/) | 部署到 DigitalOcean Droplet 的 docker-compose、兩層 nginx、cloud-init 與憑證腳本 |
| [`pages/`](pages/) | GitHub Pages 的頁面（介紹頁與影片頁） |

## 快速開始

### 需求

- Node.js 22（與 CI 相同）
- 第一次執行 e2e 時需要下載 Playwright 的 Chromium

### 1. 啟動 mock-sentry

```bash
cd mock-sentry
npm install
npm run dev
```

會同時啟動 Vite（http://localhost:5173 ，儀表板）與 Express（http://localhost:3001 ，接收端與 API）。開發時 Vite 會把 `/api` 代理到 Express。

### 2. 啟動示範網站（另開終端機）

```bash
cd huarongdao
npm install
npm run dev     # http://localhost:5174
```

```bash
cd storefront
npm install
npm run dev     # http://localhost:5175
```

在網站上操作或觸發錯誤後，回到 http://localhost:5173 就能看到資料。

### 埠號一覽

| 服務 | 埠號 |
| --- | --- |
| mock-sentry 前端（Vite） | 5173 |
| mock-sentry 後端（Express） | 3001 |
| huarongdao | 5174 |
| storefront | 5175 |
| session-viewer | 5176 |
| rr-web、remotion Studio | 3000（請避免同時啟動） |

### 讓自己的專案送資料到 mock-sentry

DSN 寫成 `http://<任意 key>@localhost:3001/<projectId>` 即可，例如：

```ts
Sentry.init({
  dsn: 'http://public@localhost:3001/1',
  // ...
})
```

huarongdao 與 storefront 的 DSN 依序取執行期設定（`public/config.js`，Docker 映像啟動時依 `SENTRY_DSN` 改寫）、建置時的 `VITE_SENTRY_DSN`，最後才是預設值。送到線上的 mock-sentry 則用 `https://public@demo-sentry.andrewdeveloper.tw/mock-sentry/<projectId>`。

### 正式版（單一埠）

```bash
cd mock-sentry
npm run build
npm start       # 前端靜態檔與 API 都在 http://localhost:3001
```

## 測試

### mock-sentry（Vitest）

```bash
cd mock-sentry
npm test             # 單元測試、每個 /api 端點的 API 測試、元件測試
npm run build
npm run test:smoke   # 啟動正式版 server，檢查首頁、SPA fallback 與 /api/stats
```

### session-viewer（Vitest）

```bash
cd session-viewer
npm test             # lib/ 的單元測試、元件測試，以及 docs/sessions/session-json.mjs 的轉換測試
npm run build
npm run test:smoke   # 以 vite preview 啟動 dist/，檢查首頁與資源，並確認 dist/ 沒有本機路徑、token、email
```

### 端對端測試（Playwright）

```bash
cd e2e
npm install
npx playwright install chromium   # 第一次使用時
npm test                          # 自動啟動 mock-sentry、huarongdao、storefront、session-viewer 並執行全部測試
npx playwright test tests/huarongdao.spec.ts   # 只跑單一檔案
npm run report                    # 開啟上次的 HTML 報告
```

埠號被其他程式佔用時可用環境變數換埠（預設值即上方埠號一覽）：

| 環境變數 | 服務 | 預設 |
| --- | --- | --- |
| `E2E_MOCK_SENTRY_PORT` | mock-sentry 後端（Express） | 3001 |
| `E2E_MOCK_SENTRY_CLIENT_PORT` | mock-sentry 前端（Vite） | 5173 |
| `E2E_HUARONGDAO_PORT` | huarongdao | 5174 |
| `E2E_STOREFRONT_PORT` | storefront | 5175 |
| `E2E_SESSION_VIEWER_PORT` | session-viewer | 5176 |

例如 `E2E_MOCK_SENTRY_PORT=3201 E2E_MOCK_SENTRY_CLIENT_PORT=5273 E2E_HUARONGDAO_PORT=5274 npm test`。Vite 以 `--strictPort` 啟動、Express 遇到埠被佔用會直接結束，所以埠被佔用時測試會明確失敗，而不是悄悄換埠；指定的埠上已有在跑的 dev server 時則會直接沿用（`reuseExistingServer`，CI 除外）。

改介面前後可用 `COMPARE_LABEL=before npm run compare`／`COMPARE_LABEL=after npm run compare` 擷取整頁截圖比對；`compare` 與 `npm run screens` 只會啟動 mock-sentry、huarongdao、storefront，不含 session-viewer。

## CI 與部署

- **CI**（[`.github/workflows/ci.yml`](.github/workflows/ci.yml)）：push 到 `main` 與 PR 時建置 `mock-sentry`、`huarongdao`、`rr-web`、`storefront`、`session-viewer`（mock-sentry 與 session-viewer 另跑 `npm test` 與 `npm run test:smoke`），執行 `remotion` 的 lint 與 bundle，以及 Playwright e2e。每個測試的描述、結果與截圖會寫進 run 的 Summary；PR 另有 `ui-compare` job，把 mock-sentry 各頁改版前後的截圖並排呈現。
- **Release**（[`.github/workflows/release.yml`](.github/workflows/release.yml)）：合併到 `main` 且 CI 通過後，把 `mock-sentry`、`huarongdao`、`storefront`、`session-viewer` 建成 Docker 映像推到 GHCR，透過 SSH 以 [`deploy/docker-compose.yml`](deploy/docker-compose.yml) 部署到 DigitalOcean Droplet（外層 nginx 負責 TLS 與網域分流，內層依路徑分到四個專案），在 CI 上 render 介紹影片，並建立附影片的 GitHub Release。

詳細設定：

- [`deploy/README.md`](deploy/README.md)：一次性設定（SSH 金鑰、DigitalOcean token、GitHub Secrets／Variables、DNS）、兩層 nginx、新增網域、本機試跑
- [`docs/deploy.md`](docs/deploy.md)：compose 各 service、環境變數、建置參數與 volume 一覽

## Claude 自動化工作流程

repo 也用來實驗以 Claude Code 協作開發：

- [`claude-loop.yml`](.github/workflows/claude-loop.yml)：在 issue 或 PR 加上 `claude:ready` label 後，由 Claude 實作並開 PR（或修好 CI／review 意見），狀態以 `claude:working`／`claude:review`／`claude:failed` label 表示；本機版本見 [`.claude/loop.md`](.claude/loop.md)。
- [`claude.yml`](.github/workflows/claude.yml)：在 issue／PR 留言提及 Claude 時回應；[`claude-code-review.yml`](.github/workflows/claude-code-review.yml)：PR 開啟時自動 review。
- [`.claude/agents/`](.claude/agents/)：依角色分工的 subagent 定義（程式設計、QA、設計、PM、研究）。
- [`CLAUDE.md`](CLAUDE.md)：給 Claude Code 的專案說明，也是最完整的架構與指令參考。
