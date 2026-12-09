# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 專案結構

同一個 git repo 內有多個彼此獨立的 npm 專案（`.git` 與 `.gitignore` 位於根目錄；根目錄沒有 `package.json`，也沒有使用 workspace）。執行 npm 指令前一定要先 `cd` 進對應的專案，各專案有自己的 `node_modules`。

- `rr-web/` — Nuxt 4 應用（Vue 3、Element Plus、Sentry、rrweb）。注意：它的 `package.json` `name` 仍是 `mock-sentry`（歷史遺留），請以資料夾名稱為準。
- `mock-sentry/` — Vite + Vue 3（TS）前端搭配 Express 後端，使用 vue-router 與 Pinia。本機替代 Sentry 的服務，接收事件並顯示 breadcrumbs。
- `huarongdao/` — Vite + Vue 3（TS）華容道小遊戲，透過 `@sentry/vue` 把事件送到 mock-sentry，作為測試用的資料來源。
- `e2e/` — Playwright 端對端測試，同時測試 huarongdao 與 mock-sentry。
- `remotion/` — Remotion 4（React 19）影片專案，由 `create-video` 的 Hello World 範本建立。

只有 `remotion/` 設定了 linter（`npm run lint`）；唯一的測試是 `e2e/` 的 Playwright 測試。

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
```

### huarongdao（測試用遊戲）
```
cd huarongdao
npm run dev          # http://localhost:5174（5173 已被 mock-sentry 使用）
npm run build        # vue-tsc -b && vite build
```
測試時先啟動 mock-sentry 的 `npm run dev`。

### remotion
```
cd remotion
npm run dev          # Remotion Studio（預設埠號 3000，與 rr-web 相同，請避免同時啟動）
npm run lint         # eslint src && tsc
npm run build        # remotion bundle，輸出到 build/
npx remotion render MockSentryIntro out/mock-sentry-intro.mp4   # 輸出 mock-sentry 介紹影片（out/ 不進 git）
npx remotion still MockSentryIntro out/f.png --frame=300 --scale=0.5   # 輸出單格畫面，檢查版面用
```
- 唯一的 composition 是 `MockSentryIntro`（1920×1080、30fps、約 41 秒），在 `src/MockSentryIntro/`：`theme.ts` 定義配色與各場景長度（`SCENES`，總長由此計算），`anim.tsx` 放共用動畫元件（`Scene`、`Appear`、`useEnter`），`scenes/` 每個檔案一個場景，`index.tsx` 用 `<Series>` 依序串接。
- `public/screens/*.png` 是 mock-sentry 與華容道的真實截圖（1440×900，由 Playwright 擷取），`ScreensScene` 用 `staticFile()` 載入；mock-sentry 的頁面內容位於截圖 x = 158…1282，以 `crop` 放大顯示。介面改版後需重新擷取。

### e2e（Playwright）
```
cd e2e
npx playwright install chromium   # 第一次使用時下載瀏覽器
npm test                          # 執行全部測試（會自動啟動 mock-sentry 與 huarongdao 的 dev server）
npx playwright test tests/huarongdao.spec.ts       # 只跑單一檔案
npx playwright test -g "解開華容道"                 # 依測試名稱篩選
npm run test:ui                   # Playwright UI 模式
npm run report                    # 開啟上次的 HTML 報告
```
本機已有在跑的 dev server 時會直接沿用（`reuseExistingServer`）。

## 架構

### rr-web
- Nuxt 自動匯入：`app/components/` 的元件、`app/composables/` 的 composable，以及 Vue API（`ref`、`onMounted`）都不需要 import。
- **錄製流程**：`useRecorder`（`app/composables/useRecorder.ts`）延遲載入 `rrweb`，把 `eventWithTime` 事件暫存在記憶體；`exportToTxt` 以「每行一個 JSON 事件」的格式下載。`app/pages/replay.vue` 讀回同樣格式的 `.txt`（以 `\n` 分割後逐行 `JSON.parse`），交給 `rrweb-player` 播放（延遲載入、僅在 client 端）。若修改匯出格式，兩邊需同步調整。
- **Sentry**：`nuxt.config.ts` 載入 `@sentry/nuxt/module`；SDK 在 `sentry.client.config.ts` / `sentry.server.config.ts` 初始化，DSN 寫死指向 sentry.io（client 端另外啟用 Sentry 自帶的 `replayIntegration`）。將此 DSN 改指向 `mock-sentry` 應是兩個專案的整合點。
- `useWeather` 直接從瀏覽器以 `$fetch` 呼叫 OpenWeather One Call 3.0。

### mock-sentry
- Express（`server/index.js`，ESM，埠號為 `PORT` 或預設 3001）提供 `/api` 底下的路由；開發時 `vite.config.ts` 會把 `/api` 代理到 Express，所以前端一律用相對路徑 `/api/...` 呼叫。
- **Sentry 接收端**：`POST /api/:projectId/envelope`（與舊版 `/store`）接收 Sentry SDK 的資料，DSN 寫成 `http://<任意key>@localhost:3001/<projectId>` 即可。`server/envelope.js` 以 Buffer 解析 envelope（replay 等二進位項目依 header 的 `length` 切割），只保存 `event` 項目，並把 breadcrumbs（`{ values: [...] }` 或陣列）正規化。事件只存在記憶體（最多 200 筆），伺服器重啟就會清空。
- 檢視 API：`GET /api/events`（列表，含 `breadcrumbCount`）、`GET /api/events/:id`（含 breadcrumbs 與原始 `raw`）、`DELETE /api/events`。
- 前端：`src/main.ts` 安裝 Pinia 與 router（`src/router/index.ts`，history 模式）；頁面放在 `src/views/`（`HomeView` 事件列表、`EventView` 事件詳情與 breadcrumbs），setup 風格的 Pinia store 放在 `src/stores/`（`useEventsStore`、`useHealthStore`）。
- Express 目前不提供 `dist/` 靜態檔，也沒有 SPA fallback，尚未建立正式環境的部署方式。

### huarongdao
- 遊戲邏輯是純函式，放在 `src/game/board.ts`（4×5 盤面、`canMove`、`isSolved`）；`src/App.vue` 負責畫面與操作。
- `src/sentry.ts` 初始化 `@sentry/vue`，DSN 預設為 `http://public@localhost:3001/1`，可用 `VITE_SENTRY_DSN` 覆寫。
- 自訂 breadcrumbs：`game.select`、`game.move`（無法移動時為 `warning`）、`game.reset`；過關與「回報目前狀態」會送 `captureMessage`，「送出測試錯誤」會丟出錯誤，由 Sentry 的 Vue errorHandler 捕捉。SDK 也會自動記錄 `ui.click`、`console` 等 breadcrumbs。
- 可點擊元素都有 `data-sentry-id`（如 `piece-caocao`、`move-up`、`throw-test-error`），搭配 `breadcrumbsIntegration({ dom: { serializeAttribute: ['data-sentry-id'] } })`，讓 `ui.click` breadcrumb 帶出語意化 ID；mock-sentry 的 `BreadcrumbList.vue` 會取出被點擊元素的 ID 顯示為「點擊 move-up」。新增可點擊元素時請一併加上。棋子另有 `data-piece`，供 e2e 定位。

### e2e
- `playwright.config.ts` 的 `webServer` 啟動兩個專案；網址集中在 `urls.ts`。
- mock-sentry 的事件存在共用的記憶體中，因此測試以 `workers: 1` 依序執行，每個測試開始前先呼叫 `DELETE /api/events` 清空。
- SDK 是非同步送出事件，驗證時用 `tests/helpers.ts` 的 `waitForEvent` 輪詢 mock-sentry API。
- 測試直接 import `huarongdao/src/game/board.ts` 的遊戲規則，`solve()` 用 BFS 求出最短解來實際破關；遊戲棋子以 `data-piece="<id>"` 定位。

## 環境注意事項
- 開發機為 Windows。用預設設定透過 HTTPS `git push` 會遇到 SSL 憑證錯誤，請改用 `git -c http.sslBackend=schannel push`。

## Agent 回覆語氣

以親切、有禮的客服語氣回覆使用者：
- 使用繁體中文，語氣溫和有禮（例如「您好」、「已為您完成」、「請問您是否需要…？」），稱呼使用者為「您」。
- 先說明結果（完成了什麼、是否成功），再補充需要使用者注意或後續可以做的事。
- 遇到失敗或無法完成時，誠懇說明原因，並提供具體的解決方式或替代方案。
- 保持簡潔，不過度客套；技術名詞、指令與檔名維持原文。
