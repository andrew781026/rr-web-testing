# mock-sentry 介紹影片腳本

- Composition：`MockSentryIntro`（`src/MockSentryIntro/`）
- 規格：1920×1080、30 fps、2996 格（約 100 秒）、含 AI 口播（Windows 內建語音 Microsoft Yating，1.15 倍速）
- 輸出：`npx remotion render MockSentryIntro out/mock-sentry-intro.mp4`

本文件依程式碼整理：時間點由各場景的 `delay`（格數）÷ 30 換算。修改場景或口播後請一併更新本文件。

口播：
- 文字在 `narration/lines.json`；執行 `npm run narration` 會用 Windows 內建語音產生 `public/narration/<場景>.wav`，並把各段長度寫入 `src/MockSentryIntro/narration.json`（加上 `-- -Voice Zhiwei -Rate 1.0` 可換聲音或語速）。
- 每段口播在場景開始後 12 格（0.4 秒）播放。場景長度取「動畫所需的最短長度」與「0.4 秒 + 口播長度 + 0.8 秒」的較大者（`theme.ts` 的 `SCENES`），所以修改口播文字後影片長度會跟著變。

共用動畫（`anim.tsx`）：
- `Scene`：每一幕開頭 10 格淡入、結尾 10 格淡出，深色背景 `#16171d`。
- `Appear`：元素淡入並由下往上移入（spring 動畫）。
- `Heading`：場景標題，以 `Appear` 出現。

## 場景總覽

| # | 場景 | 檔案 | 時間 | 格數 |
| --- | --- | --- | --- | --- |
| 1 | Sentry 是什麼？ | `SentryScene.tsx` | 0:00.0 – 0:13.8 | 0 – 414 |
| 2 | 想自己架 Sentry？ | `SelfHostScene.tsx` | 0:13.8 – 0:31.7 | 414 – 951 |
| 3 | 片名 | `TitleScene.tsx` | 0:31.7 – 0:36.9 | 951 – 1108 |
| 4 | 運作方式 | `FlowScene.tsx` | 0:36.9 – 0:53.6 | 1108 – 1608 |
| 5 | Breadcrumbs | `BreadcrumbScene.tsx` | 0:53.6 – 1:06.7 | 1608 – 2000 |
| 6 | 實際畫面 | `ScreensScene.tsx` | 1:06.7 – 1:20.0 | 2000 – 2399 |
| 7 | 三步驟開始使用 | `SetupScene.tsx` | 1:20.0 – 1:28.3 | 2399 – 2650 |
| 8 | 結尾 | `OutroScene.tsx` | 1:28.3 – 1:39.9 | 2650 – 2996 |

---

## 1. Sentry 是什麼？（0:00.0 – 0:13.8）

| 時間 | 畫面 |
| --- | --- |
| 0:00.0 | 標題「Sentry 是什麼？」 |
| 0:00.3 | 副標「開源的錯誤監控平台：程式出錯時，自動把現場資訊送到伺服器。」 |
| 0:01.0 – 0:02.2 | 四張功能卡片由左至右依序出現（間隔 0.4 秒） |

卡片內容：

| 圖示 | 標題 | 說明 |
| --- | --- | --- |
| 🐞 | 捕捉錯誤 | 前後端拋出的例外與堆疊 |
| 👣 | Breadcrumbs | 記錄出錯前的點擊、請求與換頁 |
| 🎬 | Session Replay | 像影片一樣重播出錯前的畫面操作 |
| 📊 | 集中檢視 | 搜尋、通知、分析 |

> **口播**（12.6 秒，自 0:00.4 起）：Sentry 是開源的錯誤監控平台。程式出錯時，它會自動收集例外與堆疊、出錯前的操作紀錄，還能重播使用者的畫面，集中在一個地方檢視。

## 2. 想自己架 Sentry？（0:13.8 – 0:31.7）

| 時間 | 畫面 |
| --- | --- |
| 0:13.8 | 標題「想自己架 Sentry？」 |
| 0:14.3 | 左欄「官方 self-hosted」卡片出現，0:14.6 起五個重點逐條出現（間隔 0.2 秒） |
| 0:15.3 | 右欄「mock-sentry」卡片出現（紫色外框與光暈強調），0:15.6 起五個重點逐條出現 |
| 0:18.1 | 結語「先用 **mock-sentry** 在本機驗證 SDK 與 breadcrumbs，需要完整功能時再換成正式自架。」 |

| 官方 self-hosted（•） | mock-sentry（✓） |
| --- | --- |
| Docker Compose 部署 | 一個 Node 程序 |
| 資料庫、訊息佇列等多個服務 | 資料存在記憶體 |
| 最低 4 核 CPU | `npm run dev` 秒啟動 |
| 16 GB RAM + 16 GB swap | 接收同樣的 Sentry SDK 資料 |
| 20 GB 磁碟 | breadcrumbs 檢視器 |

資料來源：<https://develop.sentry.dev/self-hosted/> 的最低需求。

> **口播**（16.7 秒，自 0:14.2 起）：想自己架 Sentry 嗎？官方的自架版本要用 Docker Compose 跑一整組服務，至少需要四核心和十六 GB 記憶體。如果只是想在本機驗證 SDK，mock sentry 只要一個 Node 程序，一行指令就能啟動。

## 3. 片名（0:31.7 – 0:36.9）

| 時間 | 畫面 |
| --- | --- |
| 0:31.7 | 四個圓點依序彈出：三個紫色小點（breadcrumbs）加一個紅色大點（錯誤） |
| 0:32.0 | 大標題「mock-**sentry**」（sentry 為紫色）放大淡入 |
| 0:32.6 | 副標「自架 Sentry 的輕量起點」 |

背景為中央偏上的紫色放射漸層。

> **口播**（4.0 秒，自 0:32.1 起）：這就是 mock sentry，自架 Sentry 的輕量起點。

## 4. 運作方式（0:36.9 – 0:53.6）

| 時間 | 畫面 |
| --- | --- |
| 0:36.9 | 標題「運作方式」 |
| 0:37.2 | 方塊「你的 App」：`@sentry/vue`、`@sentry/nuxt`、`DSN → localhost` |
| 0:38.2 | 箭頭畫出，標籤 `envelope`，之後有紫色資料點沿箭頭循環移動 |
| 0:38.6 | 方塊「mock-sentry」（強調）：`接收端 Express :3001`、`POST /api/:id/envelope`、`解析 breadcrumbs` |
| 0:39.7 | 箭頭畫出，標籤 `/api/events` |
| 0:40.1 | 方塊「事件檢視器」：`Vue + Pinia :5173`、`事件列表`、`breadcrumbs 時間軸` |
| 0:41.2 | 註記「事件只存在記憶體（最多 200 筆），重啟即清空：乾淨、免設定。」 |

> **口播**（15.5 秒，自 0:37.3 起）：只要把 SDK 的 DSN 指向本機，App 送出的資料就會進到 mock sentry。Express 負責接收與解析，Vue 檢視器再透過 API 顯示事件。資料只存在記憶體，重新啟動就清空。

## 5. Breadcrumbs（0:53.6 – 1:06.7）

| 時間 | 畫面 |
| --- | --- |
| 0:53.6 | 標題「Breadcrumbs：錯誤發生前，使用者做了什麼？」 |
| 0:54.3 – 0:57.3 | 左側時間軸，六筆 breadcrumb 由左滑入（間隔 0.6 秒） |
| 0:58.1 | 紅框錯誤卡片「Error: 華容道測試錯誤（第 2 步）」放大出現 |
| 0:58.7 | 右側說明卡片「data-sentry-id」：點擊紀錄不再是一長串 CSS 路徑，而是一眼看懂的 `點擊 throw-test-error`。 |

時間軸內容（取自華容道的實際操作）：

| 時間 | Category | 內容 | 等級 |
| --- | --- | --- | --- |
| 05:49:20.583 | `ui.click` | 點擊 piece-soldier3 | info |
| 05:49:20.584 | `game.select` | 選取 兵 | info |
| 05:49:20.590 | `game.move` | 兵 往 right 移動 | info |
| 05:49:20.865 | `ui.click` | 點擊 piece-guanyu | info |
| 05:49:20.873 | `game.move` | 關羽 無法往 down 移動 | warning（黃色） |
| 05:49:21.612 | `ui.click` | 點擊 throw-test-error | info |

> **口播**（11.9 秒，自 0:54.0 起）：錯誤發生前，使用者做了什麼？mock sentry 把每一步操作排成時間軸。搭配 data sentry id，點擊紀錄會直接顯示有意義的名稱。

## 6. 實際畫面（1:06.7 – 1:20.0）

左上角固定標籤「實際畫面」。三段截圖依序以瀏覽器視窗呈現，每段淡入淡出並緩慢放大（0.97 → 1）。

| 時間 | 截圖 | 網址列 | 字幕 | 鏡頭 |
| --- | --- | --- | --- | --- |
| 1:06.7 – 1:10.8 | `public/screens/game-played.png` | `http://localhost:5174` | 華容道：內建 Sentry SDK 的測試用遊戲 | 全圖 |
| 1:10.8 – 1:14.7 | `public/screens/events.png` | `http://localhost:5173` | 事件列表：等級、標題與 breadcrumbs 數量 | 裁切 mock-sentry 內容欄，視窗高 330 |
| 1:14.7 – 1:20.0 | `public/screens/event-detail.png` | `http://localhost:5173/events/44fa747f…` | 事件詳情：每一步操作都在時間軸上 | 裁切內容欄，向下捲動 380px |

> **口播**（12.1 秒，自 1:07.1 起）：實際看看。華容道是內建 Sentry SDK 的測試遊戲，它送出的事件會出現在 mock sentry 的事件列表，點進去就能看到完整的操作時間軸。

## 7. 三步驟開始使用（1:20.0 – 1:28.3）

每一步以編號圓圈、標題與程式碼框呈現；程式碼在步驟出現 0.3 秒後以打字效果逐字顯示（綠色等寬字）。

| 時間 | 步驟 | 程式碼 |
| --- | --- | --- |
| 1:20.5 | 1 啟動 mock-sentry | `cd mock-sentry && npm run dev` |
| 1:22.0 | 2 把 DSN 指向本機 | `Sentry.init({ dsn: 'http://public@localhost:3001/1' })` |
| 1:23.5 | 3 打開檢視器 | `http://localhost:5173` |

> **口播**（7.1 秒，自 1:20.4 起）：開始使用只要三個步驟：啟動 mock sentry，把 DSN 指向本機，再打開檢視器。

## 8. 結尾（1:28.3 – 1:39.9）

| 時間 | 畫面 |
| --- | --- |
| 1:28.3 | breadcrumbs 圓點標誌 |
| 1:28.5 | 「mock-**sentry**」放大淡入 |
| 1:29.0 – 1:29.8 | 四個標籤依序出現：本機自架、一個 Node 程序、breadcrumbs 時間軸、Playwright e2e 驗證 |
| 1:30.3 | 結語「準備好了？把 `DSN` 換成自架 Sentry，程式碼不用改。」 |

> **口播**（10.3 秒，自 1:28.7 起）：mock sentry，讓你在本機就能驗證 Sentry 整合。準備好了，只要把 DSN 換成自架的 Sentry，程式碼完全不用改。

---

## 與目前 mock-sentry 的落差

mock-sentry 已新增 Session Replay、Issue 分組、搜尋篩選、儀表板、即時更新與 Web Vitals，影片尚未反映：

- 第 2 幕 mock-sentry 欄只列「breadcrumbs 檢視器」。
- 第 4 幕的檢視器方塊只列事件列表與 breadcrumbs；箭頭標籤 `/api/events` 也只是其中一個 API。
- 第 6 幕的截圖是舊介面：事件列表已從 `/` 移到 `/events`，`/` 改為儀表板，事件詳情多了 Stack Trace 與 Replay 連結。截圖需要重新擷取。
- 第 7 幕的「打開檢視器」現在會先看到儀表板。
- 第 8 幕的標籤可考慮補上 Session Replay、Web Vitals。
