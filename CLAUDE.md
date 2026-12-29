# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 專案結構

同一個 git repo 內有多個彼此獨立的 npm 專案（`.git` 與 `.gitignore` 位於根目錄；根目錄沒有 `package.json`，也沒有使用 workspace）。執行 npm 指令前一定要先 `cd` 進對應的專案，各專案有自己的 `node_modules`。

- `rr-web/` — Nuxt 4 應用（Vue 3、Element Plus、Sentry、rrweb）。注意：它的 `package.json` `name` 仍是 `mock-sentry`（歷史遺留），請以資料夾名稱為準。
- `mock-sentry/` — Vite + Vue 3（TS）前端搭配 Express 後端，使用 vue-router 與 Pinia。本機替代 Sentry 的服務：接收錯誤事件、Sentry Logs、Session Replay（rrweb）與 Web Vitals，並提供儀表板、Issue 分組、搜尋篩選、即時更新、資料持久化與 JSON 匯出。
- `huarongdao/` — Vite + Vue 3（TS）華容道小遊戲，透過 `@sentry/vue` 把事件送到 mock-sentry，作為測試用的資料來源。
- `storefront/` — Vite + Vue 3（TS）示範電商網站（商品列表、詳情、購物車、結帳，假資料不接後端），使用 vue-router 與 Pinia，透過 `@sentry/vue` 把事件送到 mock-sentry 的 project 2，作為第二個測試資料來源。
- `session-viewer/` — Vite + Vue 3（TS）的「Session 紀錄檢視器」，開啟 `docs/sessions/export-session.mjs` 匯出的 `session.json`，依時間軸檢視主對話、subagent 與工具呼叫（不接 Sentry、不接後端，檔案只在瀏覽器讀取）。
- `e2e/` — Playwright 端對端測試，測試 huarongdao、storefront、mock-sentry 與 session-viewer。
- `remotion/` — Remotion 4（React 19）影片專案，由 `create-video` 的 Hello World 範本建立。
- `design/` — 介面設計稿（非 npm 專案）。`design/mock-sentry/` 放 mock-sentry 的設計稿：`export/` 是匯出的圖片、`source/` 是 Claude Design 畫布的原始檔（`*.dc.html` 只能在畫布裡顯示），`README.md` 列出各畫板對應的程式檔與實作上的差異；改 mock-sentry 介面時請一併對照、更新。
- `docs/` — 文件（非 npm 專案）。`docs/deploy.md` 是 Docker 設定一覽（compose 各 service、`.env` 與容器環境變數、建置參數、volume），改部署設定時請一併更新；`docs/sessions/` 放匯出的 Claude Code session 紀錄（已去識別化），用法見 `docs/sessions/README.md`；這些紀錄不會出現在 GitHub Pages（Pages 由 `release.yml` 只上傳 `pages/` 資料夾部署），但 repo 是公開的，任何人都能在 GitHub 上看到。
- `.claude/agents/` — 放依角色分工的 subagent 定義（`pg`、`qa`、`designer`、`pm`、`researcher`；frontmatter 的 description 不可含 ` #` 與半形 `: `）。

只有 `remotion/` 設定了 linter（`npm run lint`）。測試有三種：`mock-sentry/` 的 Vitest（`npm test`：`tests/server/` 的單元與 API 測試、`tests/components/` 的元件測試；`npm run test:smoke` 在 build 後啟動正式版 server 檢查首頁與 `/api/stats`）、`session-viewer/` 與 `huarongdao/` 的 Vitest（`npm test`、`npm run test:smoke`），以及 `e2e/` 的 Playwright 端對端測試。

GitHub Actions（`.github/workflows/ci.yml`）在 push 到 `main` 與 PR 時執行：建置 `mock-sentry`、`huarongdao`、`rr-web`、`storefront`、`session-viewer`（mock-sentry、session-viewer 與 huarongdao 另跑 `npm test` 與 `npm run test:smoke`），執行 `remotion` 的 lint 與 bundle，以及 `e2e/` 的 Playwright 測試（不論成敗，HTML 報告與截圖都會上傳成 artifact `playwright-report`，run 的 Summary 附下載連結；`e2e-summary` job 另把每個測試的描述、結果與截圖寫進 Summary，截圖推到 orphan 分支 `e2e-screenshots` 的 `runs/<run id>-<attempt>/` 供顯示，每次重建成單一 commit、只留最近 20 次，fork 的 PR 只顯示文字；推送時用 `--force-with-lease` 並重試，以免和 `ui-compare` 互相覆蓋）。PR 另有 `ui-compare` job：分別 checkout PR 與 base 分支，用 PR 裡的 `e2e/compare/compare.spec.ts` 以同一組資料擷取 mock-sentry 各頁，改版前後並排寫進 Summary（圖片放在同一分支的 `compare/<run id>-<attempt>/`，也上傳成 artifact `ui-compare`）。新增專案時記得一併加進 workflow。

合併到 `main` 且 CI 通過後，`.github/workflows/release.yml`（`workflow_run` 觸發）會把 `mock-sentry`、`huarongdao`、`storefront`、`session-viewer` 建成 Docker 映像（build arg `BASE=/<專案>/`）推到 GHCR，用 `digitalocean/action-doctl` 安裝 doctl、依 `DROPLET_NAME` 查出 Droplet 的 IP（找不到就用 `deploy/cloud-init.sh` 自動建立一台並裝好 Docker；或直接用 `DROPLET_HOST`），確認主機上有 Docker 後，透過 SSH 以 `deploy/docker-compose.yml` 部署到 DigitalOcean Droplet（兩層 nginx：外層 `edge`（`deploy/nginx/edge/`）對外 80/443，負責 TLS 並依網域分流，每個網站一份 `templates/<網站>.conf.template`，不認識的網域回 444，憑證每個網域一張、清單為 `.env` 的 `EDGE_DOMAINS`；內層 router `demo-sentry`（`deploy/nginx/demo-sentry/default.conf`，不管網域、轉址用相對網址）把網域 `demo-sentry.andrewdeveloper.tw`（變數 `DEMO_DOMAIN`）依路徑分流：`/mock-sentry/`、`/huarongdao/`、`/storefront/`、`/session-viewer/`，轉發時去掉前綴，`/` 則 302 轉到 GitHub Pages 的介紹影片頁 `https://andrew781026.github.io/rr-web-testing/video.html`；兩層都要設 `client_max_body_size` 與 `proxy_read_timeout`，SSE 靠 router 以 `proxy_pass_header X-Accel-Buffering` 把 app 的不緩衝標頭交給 `edge`；各專案以 Vite `base`（環境變數 `VITE_BASE`）建成子路徑版，憑證由 certbot 向 Let's Encrypt 申請，見 `deploy/issue-certs.sh`），在 CI 上 render 介紹影片，並建立 GitHub Release（標籤 `vYYYY.MM.DD.<執行編號>`，附 `mock-sentry-intro.mp4`）。需要的 Secrets 與 Droplet 設定寫在 `deploy/README.md`；沒設 Secrets 時只略過部署。

`.github/workflows/claude-loop.yml` 是以 GitHub issue 為起點的 Claude 迴圈，完全由 label 狀態控制：人工在 issue 或 PR 加上 `claude:ready` 才會啟動，執行中為 `claude:working`；成功改成 `claude:review`（issue 會開出分支 `claude/issue-<N>` 與 PR，PR 則是修好 CI／review 意見；不需改程式的需求如提問、關閉 issue，只要 Claude 有留言回報或關閉 issue 也算成功），失敗（動作出錯、沒留下任何成果，或 Claude 留言帶 `<!-- claude-loop:blocked -->` 表示卡住）改成 `claude:failed` 並留言附上 run 連結。標著 `claude:ready`／`claude:working` 的 issue／PR 上，`claude.yml` 不會回應 `@claude`，避免兩個 Claude 同時處理。跑完一律拿掉 `claude:ready`，不會自動重試，要重跑請再加一次。使用 `claude-sonnet-5-5`、`--max-turns 40`、`timeout-minutes: 30`，只允許 git、`gh issue/pr` 與 `npm ci/install/run build/run lint` 等指令。需要 Secret `CLAUDE_CODE_OAUTH_TOKEN`（`claude setup-token` 產生）或 `ANTHROPIC_API_KEY`；建議安裝 Claude GitHub App，否則用 `GITHUB_TOKEN` 推的 commit 與開的 PR 不會觸發 CI。
本機版本是 `.claude/loop.md`：在 Claude Code 輸入不帶 prompt 的 `/loop` 就會依它處理標上 `claude:local` 的 issue（每輪一個，狀態 label 與上面相同；`claude:ready` 留給 Actions，兩邊不會搶同一個 issue）。本機 loop 的 `gh`／`git push` 都透過 `.claude/loop-as.sh` 執行：有 `~/.config/claude-loop/env`（bot 帳號的 `GH_TOKEN` 與 `GIT_AUTHOR_*`，放在 repo 外）時改用 bot 帳號，否則用目前的 `gh` 帳號；留言、PR、commit 一律加上 Claude 標示。

另有 `/install-github-app` 建立的兩個 workflow：`claude.yml`（在 issue／PR 留言 `@claude` 時回應）與 `claude-code-review.yml`（PR 開啟、ready for review、重新開啟時自動 review，不含每次 push；`allowed_bots: 'claude'` 讓 claude-loop 開的 PR 也會被 review）。

## 常用指令

### rr-web（Nuxt）
```
cd rr-web
npm install        # postinstall 會執行 `nuxt prepare`（重新產生 .nuxt/）
npm run dev        # http://localhost:3000
npm run build
npm run preview
```
天氣元件需要在 `rr-web/.env` 設定 `OPENWEATHER_API_KEY`（透過 `runtimeConfig.public.openWeatherApiKey` 提供給前端）。

### mock-sentry（Vite + Express）
```
cd mock-sentry
npm run dev          # 以 concurrently 同時啟動 Vite（5173）與 Express（3001，node --watch）
npm run dev:client   # 只啟動 Vite
npm run dev:server   # 只啟動 Express（server/index.js）
npm run build        # vue-tsc -b && vite build（型別檢查就靠這個）
npm test             # Vitest：sourcemaps／events 單元測試、每個 /api 端點的 API 測試、StackTrace 元件測試
npm run test:smoke   # 需先 build：在隨機埠啟動 `npm start`，檢查首頁、SPA fallback、/api/stats
```

### huarongdao（測試用遊戲）
```
cd huarongdao
npm run dev          # http://localhost:5174（5173 已被 mock-sentry 使用）
npm run build        # vue-tsc -b && vite build
npm test             # Vitest：App.vue 的元件測試（mock 掉 src/sentry.ts）
npm run test:smoke   # 需先 build：以 vite preview 啟動 dist/ 檢查首頁、資源、config.js，並確認 dist/ 沒有本機路徑、token、email
```
測試時先啟動 mock-sentry 的 `npm run dev`。

### storefront（示範電商網站）
```
cd storefront
npm run dev          # http://localhost:5175（5173、5174 已被 mock-sentry、huarongdao 使用）
npm run build        # vue-tsc -b && vite build
npm test             # Vitest（happy-dom）：cart／toast store 的單元測試，App、CartView、CheckoutView 的元件測試（src/sentry.ts 以 mock 取代）
npm run test:smoke   # 需先 build：以 vite preview 啟動 dist/ 檢查首頁、SPA 路由、資源與 config.js（可設 VITE_BASE=/storefront/ 檢查子路徑版）
```
測試時先啟動 mock-sentry 的 `npm run dev`。

### session-viewer（Session 紀錄檢視器）
```
cd session-viewer
npm run dev          # http://localhost:5176
npm run build        # vue-tsc -b && vite build
npm test             # Vitest：lib/ 的單元測試、元件測試，以及 docs/sessions/session-json.mjs 的轉換測試
npm run test:smoke   # 需先 build：以 vite preview 啟動 dist/ 檢查首頁與資源，並確認 dist/ 沒有本機路徑、token、email
```
- 讀的是 `export-session.mjs` 另外輸出的 `session.json`（由 `docs/sessions/session-json.mjs` 產生，格式在 `src/types.ts`，說明在 `docs/sessions/README.md`）；改格式時兩邊與 `tests/unit/export-json.test.ts` 要同步。沒有參數時是載入畫面（選檔、拖放、「看範例」＝`?sample`，範例是 `src/data/sample.ts` 的合成資料），`?src=<同網站路徑>` 直接開啟（`src/lib/fetch-src.ts`：404 或回 SPA fallback 的 HTML 時顯示「找不到檔案：<路徑>」，和網路錯誤、JSON 解析失敗、格式錯誤分開；`docker/nginx.conf` 對不存在的 `*.json` 回 404）。
- 搜尋範圍是「對話」區塊目前顯示的內容（抽屜開著時只搜抽屜），收合的內容有符合時自動展開；超過 20 行的結果預設收合，錯誤結果先顯示前 14 行。配色（自動／淺色／深色）存在 `localStorage` 的 `session-viewer:theme`。
- 部署在 `https://demo-sentry.andrewdeveloper.tw/session-viewer/`：`session-viewer/Dockerfile` 以 `BASE=/session-viewer/` 建成子路徑版，nginx 只提供靜態檔（`docker/nginx.conf`：SPA fallback、`/assets/` 長快取；沒有 `entrypoint.sh`／`config.js`、不接 Sentry），compose 的 `session-viewer` service（`127.0.0.1:8082`）由 router 的 `/session-viewer/` 轉發。demo 上只能用 `?sample`（看範例）或選擇本機檔案；`docs/sessions` 的紀錄不放上 GitHub Pages，也不放上 demo。

### remotion
```
cd remotion
npm run dev          # Remotion Studio（預設埠號 3000，與 rr-web 相同，請避免同時啟動）
npm run lint         # eslint src && tsc
npm run build        # remotion bundle，輸出到 build/
npm run narration    # 依 SCRIPT.md 的口播稿重新產生 AI 口播（只重產有改動的場景；可加 -- --all、--only pain,replay、--voice <名稱>、--rate <數值>）
npm run cues         # 從口播音檔的停頓量出每句的起始格數（可加場景名，如 -- title setup），對照各幕的 delay
npm run render       # 輸出 out/mock-sentry-intro.mp4（out/ 不進 git）
npm run still -- --frame=300   # 輸出單格畫面 out/still.png（0.5 倍），檢查版面用
```
- 唯一的 composition 是 `MockSentryIntro`（1920×1080、30fps、約 3 分 50 秒，含口播與字幕），在 `src/MockSentryIntro/`。以「使用者回報壞了、本機卻重現不了」的痛點故事開場，依序為 `pain`、`sentry`、`stack`、`breadcrumbs`、`replay`、`issue`、`screens`、`title`、`selfHost`、`flow`、`setup`、`outro` 十二幕：`sentry` 的四張卡片（例外與堆疊、Breadcrumbs、Session Replay、Issue 分組）各有一幕範例，第 2–7 幕只講 Sentry 的功能，`screens` 結尾才揭曉畫面其實跑在本機，接著片名揭示 mock-sentry。故事主線與各幕的承接句寫在 `remotion/SCRIPT.md`，調整順序或口播時請保持前後銜接。
  - `theme.ts` 定義配色、場景順序（`SCENE_ORDER` = `BASE_SCENES` 的 key 順序）與各場景長度（`SCENES` = 動畫所需最短長度與口播長度取大者）；相鄰場景以 `TRANSITION`（15 格）交叉淡入淡出，`TOTAL_FRAMES` 已扣掉重疊。
  - `anim.tsx` 放共用元件（`Scene`、`Appear`、`useEnter`、`Heading`、`Subtitle`、`ProgressBar`）；`index.tsx` 用 `@remotion/transitions` 的 `<TransitionSeries>` 串接 `scenes/` 的各幕，並在每幕疊上口播音檔與字幕。
  - 字幕取自 `narration/lines.json`（由 `npm run narration` 從 SCRIPT.md 的口播稿產生）的文字，依句號／逗號切段；每段在語音說到它第一個短句時出現，時間取自 `src/MockSentryIntro/cues.json`（`npm run cues`／`npm run narration` 從音檔停頓量出每個短句的起點並寫入，量不準的場景退回按字數分配）；`Subtitle` 的 `WRITTEN` 表把口語寫法換回書面（如 `mock sentry` → `mock-sentry`）。
  - 各幕元素的出現時間（`delay`）是對著口播調的，改口播文字或重產語音後請先跑 `npm run cues` 取得每句實際起點（場景內格數，含開頭 15 格的 `NARRATION_LEAD`）、更新 delay，再用 `npm run still` 檢查畫面（`cues` 也會順便更新字幕用的 `cues.json`）。
- **AI 口播**：文字寫在 `remotion/SCRIPT.md` 最後的「口播稿」段落（每幕一個 `### N. 標題（`key`）`），這是唯一的來源。`npm run narration`（`scripts/narration.mjs`）會把它寫進 `narration/lines.json`，檢查各幕表格的「口播」欄是否與口播稿一致（不一致只警告），再用系統內建語音為有改動的場景產生 `public/narration/<場景>.wav`，並把各段秒數寫入 `src/MockSentryIntro/narration.json`。macOS 使用 `say` + `afconvert`（預設 Meijia，`--rate` 為每分鐘字數，預設 190）；Windows 呼叫 `scripts/narration.ps1` 的 WinRT OneCore 語音（預設 Yating，`--rate` 0.5–6.0）；Linux（GitHub Actions）使用 `edge-tts`（`pip install edge-tts`，需連網）+ `ffmpeg`（預設 zh-TW-HsiaoChenNeural，`--rate` 為百分比字串如 `+10%`）；其他平台不支援。wav 與 json 都進 git，任何平台都能直接 render。修改口播文字後要重跑，場景長度會自動跟著變；`ScreensScene` 的五段截圖（華容道開頭先是不編號的示範專案介紹，再接錯誤發生；事件詳情先圈 Stack Trace 再往下帶到 Breadcrumbs；Session Replay 的進度條會走到錯誤標記）與揭曉段依 `share` 比例分配場景長度，`share` 是各段口播句子的起點間隔。`remotion/SCRIPT.md` 是給人看的逐幕腳本（每幕「畫面 ｜ 口播」對照表），不記錄程式參數與時間點；修改影片內容時請先改腳本，再依腳本更新程式。
- `public/screens/*.png` 是華容道與 mock-sentry 的真實截圖（1440 寬，由 `e2e` 的 `npm run screens` 擷取），`ScreensScene` 與 `ReplayScene` 用 `staticFile()` 載入；mock-sentry 的頁面內容位於截圖 x = 144…1296（上方 62px 是導覽列），以 `crop` 放大顯示。介面改版後請重新擷取，並檢查裁切與捲動參數。

### e2e（Playwright）
```
cd e2e
npx playwright install chromium   # 第一次使用時下載瀏覽器
npm test                          # 執行全部測試（會自動啟動 mock-sentry、huarongdao 與 storefront 的 dev server）
npx playwright test tests/huarongdao.spec.ts       # 只跑單一檔案
npx playwright test -g "解開華容道"                 # 依測試名稱篩選
npm run test:ui                   # Playwright UI 模式
npm run report                    # 開啟上次的 HTML 報告
npm run screens                   # 重新擷取 remotion 影片用的截圖到 ../remotion/public/screens/
```
`npm test` 另外會啟動 session-viewer（5176，`playwright.config.ts` 的 `sessionViewerServer`）；`compare`／`screens` 只啟動 `appServers`（mock-sentry、huarongdao、storefront）。本機已有在跑的 dev server 時會直接沿用（`reuseExistingServer`）。埠號被其他程式佔用時用環境變數換埠（`e2e/urls.ts`，webServer 指令與網址都由它決定）：`E2E_MOCK_SENTRY_PORT`（Express，預設 3001）、`E2E_MOCK_SENTRY_CLIENT_PORT`（mock-sentry 的 Vite，5173）、`E2E_HUARONGDAO_PORT`（5174）、`E2E_STOREFRONT_PORT`（5175）、`E2E_SESSION_VIEWER_PORT`（5176），例如 `E2E_MOCK_SENTRY_PORT=3201 E2E_MOCK_SENTRY_CLIENT_PORT=5273 npm test`。webServer 會以 `PORT` 啟動 Express（Vite 的 `/api` 代理跟著改；e2e 不用 `node --watch`，埠被佔用時 server 直接以 exit code 1 結束），Vite 一律加 `--port <埠> --strictPort`（被佔用就失敗，不會悄悄換埠），並以 `VITE_SENTRY_DSN` 讓華容道與 storefront 送到同一個 Express（已在跑的華容道、storefront 不會換 DSN，請先關掉）。注意 `reuseExistingServer`：指定的埠上已有別人的 dev server 時會直接沿用，測試開始前的 `DELETE /api/events` 也會清掉那邊的資料，多個 agent 同時測試時請各自換一組沒人用的埠。source map 還原只抓與事件 `request.url` 同 origin 的網址，換埠後仍會還原。`COMPARE_LABEL=before|after npm run compare` 以固定資料擷取 mock-sentry 各頁整頁截圖到 `e2e/compare/shots/<label>/`（已被 gitignore），`shots/README.md` 並排比對，改 UI 前後各跑一次。`npm run screens` 使用 `playwright.screens.config.ts`（`testDir: ./capture`、viewport 1440×900），`npm test` 不會執行它。

## 架構

### rr-web
- Nuxt 自動匯入：`app/components/` 的元件、`app/composables/` 的 composable，以及 Vue API（`ref`、`onMounted`）都不需要 import。
- **錄製流程**：`useRecorder`（`app/composables/useRecorder.ts`）延遲載入 `rrweb`，把 `eventWithTime` 事件暫存在記憶體；`exportToTxt` 以「每行一個 JSON 事件」的格式下載。`app/pages/replay.vue` 讀回同樣格式的 `.txt`（以 `\n` 分割後逐行 `JSON.parse`），交給 `rrweb-player` 播放（延遲載入、僅在 client 端）。若修改匯出格式，兩邊需同步調整。
- **Sentry**：`nuxt.config.ts` 載入 `@sentry/nuxt/module`；SDK 在 `sentry.client.config.ts` / `sentry.server.config.ts` 初始化，DSN 寫死指向 sentry.io（client 端另外啟用 Sentry 自帶的 `replayIntegration`）。將此 DSN 改指向 `mock-sentry` 應是兩個專案的整合點。
- `useWeather` 直接從瀏覽器以 `$fetch` 呼叫 OpenWeather One Call 3.0。

### mock-sentry
- Express（ESM）：`server/app.js` 的 `createApp({ storage, distDir })` 建立 app 與它自己的記憶體資料（測試用它啟動乾淨的 server），`server/index.js` 依環境變數建立 storage 並在 `PORT`（預設 3001）listen。app 提供 `/api` 底下的路由；開發時 `vite.config.ts` 會把 `/api` 代理到 Express，所以前端一律用相對路徑 `/api/...` 呼叫。
- **Sentry 接收端**：`POST /api/:projectId/envelope`（與舊版 `/store`）接收 Sentry SDK 的資料，DSN 寫成 `http://<任意key>@localhost:3001/<projectId>` 即可。`server/envelope.js` 以 Buffer 解析 envelope（每個 item 保留原始 `body`，JSON 類型另外解析成 `payload`），`server/app.js` 依 item type 分派：
  - `event` → `server/events.js` 的 `toStoredEvent`：正規化 breadcrumbs、整理 stack trace（`exceptions`，最新的 frame 在前）、取出 `tags.replayId`，並計算 `issueId`（自訂 fingerprint，否則用「例外類型 + 最上層 in-app frame」，否則用把數字換成 `<n>` 的訊息，再取 sha1）。
    存入前先由 `server/sourcemaps.js` 依 source map 把 stack frame 換回原始碼位置（Sentry 的 artifact 還原）：從 frame 的網址抓腳本，讀 `sourceMappingURL`（Vite dev 的 inline data URL，或 `vite build` 產生的 `.map`；也看 `SourceMap` 標頭，都沒有就試 `<腳本>.map`），用 `@jridgewell/trace-mapping` 換算 `filename`／`lineno`／`colno`，看起來是壓縮過的函式名（`m`、`Object.m`）依 `sourcesContent` 往上找宣告還原；瀏覽器回報的原位置保留在 frame 的 `generated`（Stack Trace 滑過檔名時顯示「建置後的位置」），`raw` 與匯出不改。只抓和事件 `request.url` 同 origin 的網址（`MOCK_SENTRY_SOURCEMAP_ORIGINS` 可改成允許清單或 `*`，正式站在 `deploy/docker-compose.yml` 設成 `https://${DEMO_DOMAIN}`），不跟隨轉址、擋雲端 metadata 主機，每筆事件最多 100 個 frame、10 個腳本；每個請求逾時 3 秒、每筆事件總預算 4 秒（超過就整筆用原值），map 快取 60 秒、失敗快取 5 秒，任何失敗都保留原值；`MOCK_SENTRY_SOURCEMAPS=0` 可關閉。接收端會先等還原完成再存入並推 SSE，所以 issueId 一開始就是最終值。分組用換算後的檔案與函式（不含行號）：dev 下換算後的檔案網址與原本相同，分組不變；正式建置不同 bundle hash 會落到同一個 issue，但抓不到 map 時會用 `assets/index-<hash>.js` 分到另一個 issue。huarongdao 與 storefront 的 `vite.config.ts` 開了 `build.sourcemap: true`（`.map` 公開，原始碼本來就在公開 repo）。
  - `log` → `server/logs.js`：`Sentry.logger.*` 送出的日誌（`{version:2, items:[...]}`，attribute 為 `{value,type}`，攤平成純值）；SDK v11 預設就會送，約每 5 秒或頁面隱藏時批次上傳。
  - `replay_event` / `replay_recording` → `server/replays.js`：recording 是 `{"segment_id":N}\n` 加上 zlib 壓縮（或純 JSON）的 rrweb 事件陣列；同一 replay 的片段依 `segment_id` 串接，時間戳一律換成毫秒（Sentry 的 custom 事件用秒）。
  - `transaction` 與 `span` → `server/vitals.js` 取出 Web Vitals。SDK v11 預設用 span streaming，送的是 `span` item（`{version:2, items:[...]}`，attribute 為 `{value,type}`），數值在 `browser.web_vital.<name>.value`；LCP/CLS/INP 是沒有 URL 的獨立 span，透過 `sentry.pageload.span_id` 對應回 pageload 的頁面。
- 資料放在記憶體（事件 200 筆、日誌 1000 筆、replay 50 個、vitals 樣本 1000 筆），並由 `server/storage.js` 存成 `mock-sentry/.data/store.json`（已被 `.gitignore` 的 `.data` 忽略），伺服器重啟後自動載回。寫入有 1 秒 debounce，關閉時（SIGINT/SIGTERM，含 `node --watch` 重啟）會立即寫入。`MOCK_SENTRY_DATA_DIR` 可改存放位置，`MOCK_SENTRY_PERSIST=0` 可關閉持久化。`DELETE /api/events` 會一次清空全部，包含磁碟上的檔案。
- 檢視 API：`/api/events`、`/api/events/:id`（含 breadcrumbs、exceptions、`replayAvailable`、原始 `raw`）、`/api/issues`（每個 issue 含 `groupTitle`（數字換成 `<n>`）、`culprit`（最上層專案程式碼的「函式 · 檔案:行」）、`userCount`（`user` 或 replay 的不重複數）、`replayIds`、近 12 分鐘的 `trend`）、`/api/issues/:id`（另含事件與 `replays` 摘要）、`/api/replays`、`/api/replays/:id`（含 rrweb `events`）、`/api/vitals`（各頁 p75 與評等）、`/api/logs`、`/api/stats`（儀表板用，`?project=<id>` 只算該專案）。匯出：`/api/export/events`（含原始 `raw`）、`/api/export/logs`、`/api/export`（全部，格式同磁碟快照），都以 `Content-Disposition: attachment` 回傳 JSON 檔。`/api/stream` 是 Server-Sent Events，有新資料時推送 `{ kind: 'events' | 'logs' | 'replays' | 'vitals' | 'cleared' }`。
- 前端：`src/router/index.ts`（history 模式）路由為 `/` 儀表板、`/events`、`/events/:id`、`/issues`、`/issues/:id`、`/replays`、`/replays/:id`、`/logs`、`/vitals`，頁面在 `src/views/`。主選單只有儀表板、Issues、Web Vitals；事件、Replays、日誌列表從儀表板的數字卡進入。`/events/:id` 由 `EventRedirect.vue` 轉到 `/issues/<issueId>?event=<id>`。
- Issue 詳情（`IssueView.vue`）是一整頁上下捲動：標頭（標題、culprit、事件數、使用者數、趨勢）下方的區段分頁列固定在頂端，依序是 `#event`（事件切換、tags、`StackTrace.vue`）、`#breadcrumbs`（類別篩選與時間軸，時間以事件為 0 秒）、`#replay`（這個 Issue 的錄影、播放器與操作時間軸）、`#logs`（同一段 replay session 的日誌，標出事件時間點）；`?event=` 指定事件，預設最新一筆。「原始 JSON」與「查看完整紀錄」開啟 `RecordsDrawer.vue` 抽屜，不換頁。「清除全部資料」在儀表板，按下後要再按「確定清除」。
- 樣式集中在 `src/style.css`（淺色為主、附深色模式的 token；按鈕 `.btn`、下拉選單 `.select`、等級 `.level--*` 等元件與設計稿一致），breadcrumb 的描述邏輯在 `src/utils/breadcrumbs.ts`。setup 風格的 Pinia store 在 `src/stores/`（`events`、`issues`、`replays`、`logs`、`insights`、`live`），共用的 fetch 與格式化函式在 `src/api.ts`。`live` store 連上 `/api/stream`，只重新抓取已載入過的列表。
- `components/ReplayPlayer.vue` 用 `rrweb-player` 播放；SDK 的完整快照在 Vue 掛載前就拍下，所以播放器不會停在第一次使用者互動之前（空白畫面），`startAt` 指定起點，`goto(ms)` 供「跳到錯誤」與操作時間軸使用。`TimelineChart.vue` 是純 SVG 長條圖（顏色 `--chart-bar`）。
- 正式環境：`dist/` 存在時（`npm run build` 後）Express 會一併提供前端靜態檔，非 `/api/` 的 GET 都回傳 `index.html`（SPA fallback），所以前後端共用 3001 一個埠；`npm start` 啟動。`mock-sentry/Dockerfile` 以此打包，資料目錄是 volume `/data`。

### huarongdao
- 遊戲邏輯是純函式，放在 `src/game/board.ts`（4×5 盤面、`canMove`、`isSolved`）；`src/App.vue` 負責畫面與操作。
- `src/sentry.ts` 初始化 `@sentry/vue`，DSN 依序取：執行期設定 `window.__HUARONGDAO_CONFIG__.sentryDsn`（`public/config.js`，Docker 映像啟動時由 `docker/entrypoint.sh` 依 `SENTRY_DSN` 環境變數改寫）、建置時的 `VITE_SENTRY_DSN`、預設 `http://public@localhost:3001/1`。`huarongdao/Dockerfile` 以 nginx 提供靜態檔。另外啟用 `browserTracingIntegration`（Web Vitals）與 `replayIntegration`（不遮蔽文字），取樣率都是 1.0。
- 自訂 breadcrumbs：`game.select`、`game.move`（無法移動時為 `warning`）、`game.reset`（訊息為「重新開始」或過關橫幅的「再玩一次」），透過 `src/sentry.ts` 的 `record()` 記錄，同一筆也會以 `Sentry.logger.info/warn` 送成日誌（屬性含 `category` 與 data 欄位）。`throwTestError` 裡丟出錯誤的那一行（`throw new Error(...)`）位於 `App.vue` 第 87 行，remotion 影片有引用這個行號，修改 `App.vue` 時請留意；過關與「回報目前狀態」會送 `captureMessage`，「送出測試錯誤」會丟出錯誤，由 Sentry 的 Vue errorHandler 捕捉。SDK 也會自動記錄 `ui.click`、`console` 等 breadcrumbs。
- 可點擊元素都有 `data-sentry-id`（如 `piece-caocao`、`move-up`、`throw-test-error`），搭配 `breadcrumbsIntegration({ dom: { serializeAttribute: ['data-sentry-id'] } })`，讓 `ui.click` breadcrumb 帶出語意化 ID；mock-sentry 的 `src/utils/breadcrumbs.ts` 會取出被點擊元素的 ID 顯示為「點擊 move-up」。新增可點擊元素時請一併加上。棋子另有 `data-piece`，供 e2e 定位。
- 無障礙：空格是 `button`（`aria-label`「空格（第 N 欄、第 M 列）」）、選取中的棋子有 `aria-pressed`、狀態列是 `role="status"` + `aria-live`；方向鍵與工具按鈕至少 44×44px。過關後棋子與空格停用，顯示過關橫幅與「再玩一次」（`data-sentry-id="play-again"`，焦點自動移過去）。`style.css` 依 `prefers-color-scheme` 提供深色模式。

### storefront
- 路由（`src/router/index.ts`，history 模式）：`/` 商品列表、`/products/:id`、`/cart`、`/checkout`，頁面在 `src/views/`。商品假資料在 `src/data/products.ts`，購物車是 setup 風格的 Pinia store `src/stores/cart.ts`（`add`、`setQty`、`remove`、`clear`、`total`）；`add` 會透過 `src/stores/toast.ts` 在頁面底部顯示「已加入購物車：<商品> ×<數量>」（`App.vue` 的 `role="status"` live region，3 秒後消失）。購物車表格有「商品、數量、小計」表頭，數量輸入框以「<商品名稱> 的數量」標示；按鈕與輸入框至少 44px 高（`style.css` 的 `--tap`），測試用的 `.danger` 按鈕是外框樣式。
- `src/sentry.ts` 與 huarongdao 同樣提供 `initSentry` 與 `record()`（breadcrumb + `Sentry.logger`）；DSN 依序取 `window.__STOREFRONT_CONFIG__.sentryDsn`（`public/config.js`）、`VITE_SENTRY_DSN`、預設 `http://public@localhost:3001/2`，`environment` 為 `storefront-dev`，`browserTracingIntegration({ router })` 會記錄路由切換。
- 自訂 breadcrumbs：`cart.add`、`cart.update`、`cart.remove`、`checkout.submit`；送出訂單會 `captureMessage`，結帳頁「模擬付款失敗」先在表單上方顯示 `role="alert"` 的付款失敗提示（購物車保留），再丟出錯誤。可點擊元素都有 `data-sentry-id`（如 `add-to-cart`、`checkout-submit`、`simulate-payment-failure`），新增時請一併加上；商品卡片與購物車列另有 `data-product`，供 e2e 定位。數量只接受正整數（`stores/cart.ts` 的 `isValidQty()`，`add()` 忽略無效值）；詳情頁在離開輸入框或按「加入購物車」時若數量無效，於輸入框下方的 `aria-live` 區域顯示「請輸入 1 以上的整數」（`.field-error`），同時才加上 `aria-invalid`／`aria-describedby`，改成正整數立刻隱藏，輸入中不顯示。`storefront/Dockerfile` 與 huarongdao 相同，以 nginx 提供靜態檔，映像啟動時由 `docker/entrypoint.sh` 依 `SENTRY_DSN` 環境變數改寫 `config.js`。

### e2e
- `playwright.config.ts` 的 `webServer` 啟動 mock-sentry、huarongdao、storefront（`appServers`）與 session-viewer；網址集中在 `urls.ts`。
- 測試檔：`huarongdao.spec.ts`（遊戲與事件）、`storefront.spec.ts`（購物車、結帳、付款失敗錯誤與日誌，事件屬於專案 2）、`mock-sentry.spec.ts`（事件列表與 Breadcrumbs 區段、stack trace 與原始 JSON 抽屜、Issue 合併、搜尋篩選、即時更新、Replay 區段、Web Vitals、儀表板、清除全部）、`mock-sentry-pages.spec.ts`（儀表板與專案篩選、Issue 詳情的事件切換、專案篩選、Replays 列表、清除全部的確認、Logs 區段與完整紀錄抽屜）、`logs-and-storage.spec.ts`（日誌、匯出、持久化）、`session-viewer.spec.ts`（檢視器的範例、抽屜與搜尋冒煙測試）。
- 每個測試都要寫描述：`test('標題', about('驗證什麼'), async (...) => {})`（`helpers.ts` 的 `about()` 加上 `description` annotation），會顯示在 HTML 報告與 CI Summary；缺少時 Summary 會標示「未提供描述」。
- `summary-reporter.ts` 在每次執行後產生 `e2e/summary/`（`README.md` 含截圖、`TEXT.md` 純文字、`shots/`，已被 gitignore），本機可直接開 `summary/README.md` 檢視。
- 截圖：`screenshot: 'on'` 讓每個測試都留下最終畫面；關鍵步驟用 `helpers.ts` 的 `snap(page, '名稱')` 另存命名截圖（附在 HTML 報告的 Attachments），新增測試時請在重要畫面加上。`npm run report` 可在本機查看。
- storefront 的購物車只存在記憶體，測試要透過頁內連結切換頁面，直接 `goto` 結帳頁會是空的購物車。
- mock-sentry 的事件存在共用的記憶體中，因此測試以 `workers: 1` 依序執行，每個測試開始前先呼叫 `DELETE /api/events` 清空。
- SDK 是非同步送出事件，驗證時用 `tests/helpers.ts` 的 `waitForEvent` / `waitForApi` 輪詢 mock-sentry API。Replay 片段約每 5 秒上傳；LCP/CLS/INP 要等頁面隱藏才送，測試會關閉遊戲分頁觸發。
- SDK 的 Dedupe 會丟掉連續兩個完全相同的事件，測試若要送兩次同樣的訊息，中間需讓內容不同（例如先移動棋子改變步數）。
- 測試直接 import `huarongdao/src/game/board.ts` 的遊戲規則，`solve()` 用 BFS 求出最短解來實際破關；遊戲棋子以 `data-piece="<id>"` 定位。

## 環境注意事項
- 開發機有 Windows 與 macOS。Windows 上用預設設定透過 HTTPS `git push` 會遇到 SSL 憑證錯誤，請改用 `git -c http.sslBackend=schannel push`。
- **fetch 不抓截圖分支**：`e2e-screenshots` 是 CI 常重建、force push 的 orphan 分支（單一 commit 約 600 MiB），全部 fetch 時每次要下載約 230 MB，會讓 `git fetch` 很慢甚至卡住。每台機器的 clone 請設定一次負向 refspec（需 git ≥ 2.29，macOS 與 Windows PowerShell 指令相同）：`git config --add remote.origin.fetch '^refs/heads/e2e-screenshots'`，並刪掉已抓過的 `git update-ref -d refs/remotes/origin/e2e-screenshots`。`.git/config` 不進版控，但 worktree 共用同一份設定。平常只 fetch 需要的分支（`git fetch origin main` 或 PR 分支）；截圖請在 Actions Summary 或 GitHub 網頁上看，真的需要時再明確 `git fetch origin e2e-screenshots`。macOS 沒有 `timeout` 指令，限時請用 `perl -e 'alarm 120; exec @ARGV' git fetch origin main`。

## 協作偏好

- **待辦**：未完成的工作與尚未決定的建議記在根目錄的 `TODO.md`，使用者問「還剩什麼」時從那裡開始，動手前先確認現況；做完的項目請從 `TODO.md` 刪除。
- **改介面要留比對截圖**：動 UI 前先擷取改版前截圖（`cd e2e && COMPARE_LABEL=before npm run compare`），測試在關鍵畫面加 `snap()`；開 PR 後確認 CI 的 `ui-compare` Summary 有改版前後並排的畫面，並把連結給使用者。
- **埠號被佔用時換埠測試**：3001 等埠被其他程式佔用時，不要停掉那個程式，改用 `E2E_MOCK_SENTRY_PORT`、`E2E_MOCK_SENTRY_CLIENT_PORT`、`E2E_HUARONGDAO_PORT`、`E2E_STOREFRONT_PORT`、`E2E_SESSION_VIEWER_PORT` 換埠（例如 `E2E_MOCK_SENTRY_PORT=3201 E2E_MOCK_SENTRY_CLIENT_PORT=5273 npm test`）；多個 agent 同時跑 e2e 時各用一組沒人用的埠，以免沿用（`reuseExistingServer`）並清掉別人的 mock-sentry 資料。
- **語音輸入**：使用者常用語音輸入，可能有錯字或簡繁混用，請依上下文判斷（例如「break」是 Breadcrumbs），用一句話說明你的理解後直接做。使用者不使用 Pencil，Pencil MCP 沒連上不必提出。
- **專案記錄放在 repo**：需要跨 session 保留的資訊寫進這個檔案或 `TODO.md`，不要寫到使用者目錄（`~/.claude/`）的 memory。
- **交辦的工作交給 subagent**：使用者每次交辦的工作（讀檔、改檔、執行指令等）都開一個 subagent（Agent 工具）執行，不要在主 agent 直接操作；主 agent 負責理解需求、交代任務與回報結果。
- **委派給專家 agent**：交辦工作給 subagent 時，依角色選用 `.claude/agents/` 的專家：`pg`（程式設計師；寫程式、commit／PR／CI／部署）、`qa`（測試與驗證）、`designer`（介面與設計稿）、`pm`（需求釐清、拆解任務、`TODO.md`、issue）、`researcher`（查資料、搜尋程式碼，唯讀）；一個任務可依序交給多個角色。
- **pg 開發、qa 驗收，合作完成**：改程式的任務由 `pg` 與 `qa` 一起完成。`pg` 負責開發，並自己寫、自己跑單元測試、每個 API 的 API 測試、前端元件測試與 smoke test（見 `.claude/agents/pg.md`），開 PR，但不自行驗收。`qa` 在 `pg` 開發時就先擬好驗收清單（每項附驗證方法）交給 `pg` 參考；`pg` 開 PR 後，`qa` 跑 e2e 全套並逐項嚴格驗收，也檢查 `pg` 的測試是否真的有意義。不通過就把重現步驟交回 `pg` 修正，修好後 `qa` 再驗收，來回到全部通過為止。使用者說「QA 驗收通過、CI 全綠就合併」時，兩項都通過才合併。
- **每次修改都要 commit 並開 PR**：任何改動（程式、設定、文件、`.claude/agents/`）完成後都要從 `main` 開分支、commit、push 並開 PR，回報時附上 PR 連結；不要直接 commit 到 `main`，也不要把改動留在工作區沒提交。是否合併依使用者指示（使用者說「CI 全綠就合併」時才合併）。
- **設計先出稿再實作**：designer 做事前先在 Claude Design 畫設計稿給使用者查閱，使用者確認 OK 後才實作。
- **保存 session 紀錄**：使用者要求保留 session 時，用 `node docs/sessions/export-session.mjs` 匯出到 `docs/sessions/`，提交前檢查去識別化結果。

## Agent 回覆語氣

以親切、有禮的客服語氣回覆使用者：
- 使用繁體中文，語氣溫和有禮（例如「您好」、「已為您完成」、「請問您是否需要…？」），稱呼使用者為「您」。
- 先說明結果（完成了什麼、是否成功），再補充需要使用者注意或後續可以做的事。
- 遇到失敗或無法完成時，誠懇說明原因，並提供具體的解決方式或替代方案。
- 保持簡潔，不過度客套；技術名詞、指令與檔名維持原文。
