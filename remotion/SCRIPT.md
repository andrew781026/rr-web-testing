# mock-sentry 介紹影片腳本

- Composition：`MockSentryIntro`（`src/MockSentryIntro/`）
- 規格：1920×1080、30 fps、4439 格（約 2 分 28 秒）、含 AI 口播（macOS 內建語音 Meijia，每分鐘 190 字）與燒錄字幕
- 輸出：`npm run render`（→ `out/mock-sentry-intro.mp4`）；單格檢查：`npm run still -- --frame=<格數>`

本文件依程式碼整理。總覽表為影片中的絕對時間；各幕的畫面表為「場景內」時間（場景開始後的秒數 = 程式中的 `delay` 格數 ÷ 30），所以改口播造成場景長度變動時，只需更新總覽表。修改場景或口播後請一併更新本文件。

口播與字幕：
- 文字在 `narration/lines.json`；`npm run narration`（`scripts/narration.mjs`）用系統內建語音產生 `public/narration/<場景>.wav`，並把各段長度寫入 `src/MockSentryIntro/narration.json`。macOS 用 `say`（預設 Meijia），Windows 用 OneCore（預設 Yating）；可加 `-- --voice <名稱> --rate <數值> --only <場景,…>`。
- 每段口播在場景開始後 15 格（0.5 秒，交叉淡入結束時）播放。場景長度取「動畫所需的最短長度」與「0.5 秒 + 口播長度 + 0.8 秒」的較大者（`theme.ts` 的 `SCENES`），所以修改口播文字後影片長度會跟著變。
- 字幕取自同一份 `lines.json`，依句號切句、過長時再依逗號切段，按字數比例分配口播時間；`mock sentry`、`data sentry id`、`兩點四十七分` 會顯示成 `mock-sentry`、`data-sentry-id`、`2:47`。

共用元件（`anim.tsx`）與轉場：
- 相鄰場景以 15 格（0.5 秒）交叉淡入淡出（`@remotion/transitions` 的 `fade()`），所以每幕的開頭與前一幕的結尾重疊；最後一幕自行在結尾 20 格淡出。
- `Scene`：深色背景 `#16171d`，底部保留字幕空間。`Appear`：元素淡入並由下往上移入（spring）。`Heading`：場景標題。
- `ProgressBar`：畫面最底的紫色進度條；`Subtitle`：底部半透明字幕條。

## 場景總覽

| # | 場景 | 檔案 | 時間 | 格數 | 口播長度 |
| --- | --- | --- | --- | --- | --- |
| 1 | 痛點：重現不了 | `PainScene.tsx` | 0:00.0 – 0:19.1 | 0 – 573 | 17.8 秒 |
| 2 | Sentry：把現場帶回來 | `SentryScene.tsx` | 0:18.6 – 0:39.3 | 558 – 1180 | 19.4 秒 |
| 3 | 想自己架 Sentry？ | `SelfHostScene.tsx` | 0:38.8 – 0:57.8 | 1165 – 1735 | 17.7 秒 |
| 4 | 片名 | `TitleScene.tsx` | 0:57.3 – 1:02.5 | 1720 – 1876 | 3.9 秒 |
| 5 | 運作方式 | `FlowScene.tsx` | 1:02.0 – 1:21.1 | 1861 – 2433 | 17.8 秒 |
| 6 | Breadcrumbs | `BreadcrumbScene.tsx` | 1:20.6 – 1:33.9 | 2418 – 2816 | 12.0 秒 |
| 7 | Session Replay | `ReplayScene.tsx` | 1:33.4 – 1:46.7 | 2801 – 3202 | 12.0 秒 |
| 8 | 實際畫面 | `ScreensScene.tsx` | 1:46.2 – 2:04.7 | 3187 – 3741 | 17.1 秒 |
| 9 | 三步驟開始使用 | `SetupScene.tsx` | 2:04.2 – 2:12.9 | 3726 – 3987 | 7.4 秒 |
| 10 | 結尾 | `OutroScene.tsx` | 2:12.4 – 2:28.0 | 3972 – 4439 | 14.3 秒 |

---

## 1. 痛點：重現不了（`pain`）

背景為左上角偏紅的暗色放射漸層，與後面的紫色主色形成「問題 → 解答」的對比。

| 場景內 | 畫面 |
| --- | --- |
| +0.2 | 大字時鐘「02:47」放大淡入（冒號每 0.5 秒閃爍），旁註「🌙 凌晨，手機亮了」 |
| +1.5 | 左卡「客服｜使用者回報」：訊息泡泡「按了「送出」就壞了 😡」 |
| +5.0 | 泡泡下方出現模糊的截圖縮圖與「📷 截圖.jpg」 |
| +7.0 | 右卡「你的電腦」（終端機）：`$ npm run dev`、`ready in 312 ms`、`$ 點擊「送出」× 20`、`✓ 一切正常` 逐行出現 |
| +11.0 | 紅色印章「無法重現」由大縮小蓋在終端機上 |
| +12.5 / +14.2 / +15.7 | 底部三個問題依序出現：使用者做了什麼？／哪一行出錯？／當時畫面長怎樣？ |

> **口播**：凌晨兩點四十七分，客服傳來訊息：使用者說，按了送出就壞了。只有一張模糊的截圖。你在本機試了一遍又一遍，一切正常，就是重現不了。使用者到底做了什麼？哪一行出錯？當時畫面長怎樣？

## 2. Sentry：把現場帶回來（`sentry`）

| 場景內 | 畫面 |
| --- | --- |
| +0.0 | 標題「Sentry：把**現場**帶回來」（現場為紫色） |
| +0.3 | 副標「開源的錯誤監控平台：程式出錯時，自動把現場資訊送到伺服器。」 |
| +5.8 / +8.8 / +11.8 / +15.0 | 四張卡片依口播依序出現，每張頂端以紅字標出它回答的問題 |

| 問題 | 圖示 | 標題 | 說明 |
| --- | --- | --- | --- |
| 哪一行出錯？ | 🐞 | 例外與堆疊 | 錯誤類型、訊息與出錯的程式碼位置 |
| 使用者做了什麼？ | 👣 | Breadcrumbs | 出錯前的點擊、請求與換頁 |
| 當時畫面長怎樣？ | 🎬 | Session Replay | 像影片一樣重播出錯前的操作 |
| 影響了多少人？ | 📊 | Issue 分組 | 同類錯誤合併計數、通知與分析 |

> **口播**：這正是 Sentry 要解決的問題。程式出錯時，它會自動帶回現場：例外與堆疊告訴你哪一行出錯，breadcrumbs 記下使用者的每一步，Session Replay 重播當時的畫面，同類錯誤還會合併成 Issue，讓你知道影響了多少人。

## 3. 想自己架 Sentry？（`selfHost`）

| 場景內 | 畫面 |
| --- | --- |
| +0.0 | 標題「想自己架 Sentry？」 |
| +0.5 | 左欄「官方 self-hosted」卡片出現，+0.8 起五個重點逐條出現（間隔 0.2 秒） |
| +1.5 | 右欄「mock-sentry」卡片出現（紫色外框與光暈強調），+1.8 起五個重點逐條出現 |
| +4.3 | 結語「先用 **mock-sentry** 在本機驗證 SDK，需要完整功能時再換成正式自架。」 |

| 官方 self-hosted（•） | mock-sentry（✓） |
| --- | --- |
| Docker Compose 部署 | 一個 Node 程序 |
| 資料庫、訊息佇列等多個服務 | 資料存在記憶體 |
| 最低 4 核 CPU | `npm run dev` 秒啟動 |
| 16 GB RAM + 16 GB swap | 接收同樣的 Sentry SDK 資料 |
| 20 GB 磁碟 | Issue、Replay、Web Vitals 檢視器 |

資料來源：<https://develop.sentry.dev/self-hosted/> 的最低需求。

> **口播**：想自己架 Sentry 嗎？官方的自架版本要用 Docker Compose 跑一整組服務，至少需要四核心和十六 GB 記憶體。如果只是想在本機驗證 SDK，mock sentry 只要一個 Node 程序，一行指令就能啟動。

## 4. 片名（`title`）

| 場景內 | 畫面 |
| --- | --- |
| +0.0 | 四個圓點依序彈出：三個紫色小點（breadcrumbs）加一個紅色大點（錯誤） |
| +0.3 | 大標題「mock-**sentry**」（sentry 為紫色）放大淡入 |
| +0.9 | 副標「自架 Sentry 的輕量起點」 |

背景為中央偏上的紫色放射漸層。

> **口播**：這就是 mock sentry，自架 Sentry 的輕量起點。

## 5. 運作方式（`flow`）

| 場景內 | 畫面 |
| --- | --- |
| +0.0 | 標題「運作方式」 |
| +0.3 | 方塊「你的 App」：`@sentry/vue`、`@sentry/nuxt`、`DSN → localhost` |
| +1.3 | 箭頭畫出，標籤 `envelope`，之後有紫色資料點沿箭頭循環移動 |
| +1.7 | 方塊「mock-sentry」（強調）：`Express :3001`、`POST /api/:id/envelope`、`event · replay · span` |
| +2.8 | 箭頭畫出，標籤 `/api + SSE` |
| +3.2 | 方塊「檢視器」：`Vue + Pinia :5173`、`儀表板 · Issues`、`Replay · Web Vitals` |
| +10.0 | 註記「資料只存在記憶體，重啟即清空；有新資料時透過 SSE 即時更新畫面。」 |

> **口播**：只要把 SDK 的 DSN 指向本機，錯誤、replay 和效能資料都會送進 mock sentry。Express 負責接收與解析，Vue 檢視器透過即時串流自動更新。資料只存在記憶體，重新啟動就清空。

## 6. Breadcrumbs（`breadcrumbs`）

| 場景內 | 畫面 |
| --- | --- |
| +0.0 | 標題「Breadcrumbs：錯誤發生前，使用者做了什麼？」 |
| +0.7 – +3.7 | 左側時間軸，六筆 breadcrumb 由左滑入（間隔 0.6 秒） |
| +4.5 | 紅框錯誤卡片「Error: 華容道測試錯誤（第 2 步）」放大出現 |
| +5.1 | 右側說明卡片「data-sentry-id」：點擊紀錄不再是一長串 CSS 路徑，而是一眼看懂的 `點擊 throw-test-error`。 |

時間軸內容（取自華容道的實際操作）：

| 時間 | Category | 內容 | 等級 |
| --- | --- | --- | --- |
| 05:48:49.983 | `ui.click` | 點擊 piece-soldier3 | info |
| 05:48:49.984 | `game.select` | 選取 兵 | info |
| 05:48:49.990 | `game.move` | 兵 往 right 移動 | info |
| 05:48:50.265 | `ui.click` | 點擊 piece-guanyu | info |
| 05:48:50.273 | `game.move` | 關羽 無法往 down 移動 | warning（黃色） |
| 05:48:51.012 | `ui.click` | 點擊 throw-test-error | info |

> **口播**：回到開頭的問題：使用者做了什麼？mock sentry 把每一步操作排成時間軸。搭配 data sentry id，點擊紀錄會直接顯示有意義的名稱。

## 7. Session Replay（`replay`）

| 場景內 | 畫面 |
| --- | --- |
| +0.0 | 標題「Session Replay：當時**畫面**長怎樣？」 |
| +0.3 | 左側播放器：裁切 `public/screens/replay.png` 中 rrweb 播放器的畫面（x 244…1160、y 300…870），下方是自繪的時間軸 |
| +1.0 – +8.3 | 播放頭由左往右移動，停在 82% 處的紅色錯誤標記 |
| +8.3 | 播放器外框轉紅並閃爍光暈，下方出現「⚠ Error: 華容道測試錯誤（第 2 步）」 |
| +1.3 / +3.0 / +5.7 | 右側三個重點：不必再請使用者描述／錄下出錯前的每個動作／從錯誤直接跳到重播 |

> **口播**：當時畫面長怎樣？不用再請使用者描述。Session Replay 錄下出錯前的每個動作，直接從錯誤跳到重播，親眼看到問題發生的那一刻。

## 8. 實際畫面（`screens`）

左上角固定標籤「實際畫面」。五段截圖依序以瀏覽器視窗呈現，每段淡入淡出並緩慢放大（0.97 → 1）；長度依 `share` 比例分配場景長度（50 : 30 : 26 : 36 : 38）。截圖由 `e2e` 的 `npm run screens` 擷取。

| 順序 | 截圖 | 網址列 | 字幕 | 鏡頭 |
| --- | --- | --- | --- | --- |
| 1 | `game-played.png` | `http://localhost:5174` | 華容道：內建 Sentry SDK 的測試用遊戲 | 全圖 |
| 2 | `dashboard.png` | `http://localhost:5173` | 儀表板：事件、Issues、Replay 與 Web Vitals 一覽 | 裁切內容欄，向下捲動 180px |
| 3 | `issues.png` | `http://localhost:5173/issues` | Issues：同類錯誤合併並累計次數 | 裁切內容欄，視窗高 420 |
| 4 | `event-detail.png`（整頁） | `http://localhost:5173/events/d12a264a…` | 事件詳情：Stack Trace 與完整的操作時間軸 | 裁切內容欄，向下捲動 560px |
| 5 | `vitals.png` | `http://localhost:5173/vitals` | Web Vitals：每個頁面的 p75 與評等 | 裁切內容欄，向下捲動 100px |

> **口播**：實際看看。華容道是內建 Sentry SDK 的測試遊戲。它送出的資料會出現在儀表板，同類錯誤合併成 Issue，事件詳情有堆疊和完整的操作時間軸，Web Vitals 則顯示每個頁面的效能。

## 9. 三步驟開始使用（`setup`）

每一步以編號圓圈、標題與程式碼框呈現；程式碼在步驟出現 0.3 秒後以打字效果逐字顯示（綠色等寬字）。

| 場景內 | 步驟 | 程式碼 |
| --- | --- | --- |
| +0.5 | 1 啟動 mock-sentry | `cd mock-sentry && npm run dev` |
| +2.0 | 2 把 DSN 指向本機 | `Sentry.init({ dsn: 'http://public@localhost:3001/1' })` |
| +3.5 | 3 打開儀表板 | `http://localhost:5173` |

> **口播**：開始使用只要三個步驟：啟動 mock sentry，把 DSN 指向本機，再打開儀表板。

## 10. 結尾（`outro`）

| 場景內 | 畫面 |
| --- | --- |
| +0.2 | 呼應開場：「下次使用者說「壞了」，你已經**知道發生了什麼**。」 |
| +3.3 | breadcrumbs 圓點標誌 |
| +3.5 | 「mock-**sentry**」放大淡入 |
| +4.2 – +5.5 | 五個標籤依序出現：一個 Node 程序、Breadcrumbs、Session Replay、Issue 分組、Web Vitals |
| +8.7 | 結語「準備好了？把 `DSN` 換成自架 Sentry，程式碼不用改。」 |
| 最後 0.7 秒 | 整個畫面淡出到黑 |

> **口播**：下次使用者說壞了，你已經知道發生了什麼。mock sentry，在本機就能驗證 Sentry 整合，準備好了，只要把 DSN 換成自架的 Sentry，程式碼完全不用改。
