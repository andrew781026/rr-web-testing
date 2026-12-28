# mock-sentry 設計稿

mock-sentry 介面改版的設計稿（2026-12），以 Claude 的 Design 畫布製作，程式實作見 PR #25。

- **設計稿**：<https://claude.ai/artifact/DwaVittcJU6upF49fvfhMZ#page-dcb81aee8d83>（畫布的「mock-sentry」page；只有擁有者與被分享的人打得開，其他人請看 `export/` 的圖片）
- **實作後的畫面**：PR 的 CI run Summary 會有 `ui-compare` 的改版前後截圖；本機可用 `cd e2e && COMPARE_LABEL=after npm run compare` 擷取到 `e2e/compare/shots/`

## 資料夾

| 路徑 | 內容 |
| --- | --- |
| `export/` | 從設計稿匯出的圖片（Share › Export），GitHub 上直接檢視 |
| `source/` | 畫布原始檔：`canvas.json`（整份畫布的索引：page、畫板位置與標題，四個 page 共用這一份）與 mock-sentry 每張畫板的 `*.dc.html`。這是 Design 畫布的格式，要在畫布裡才顯示得出來，直接用瀏覽器開會是空白；用途是之後上傳回畫布繼續修改 |

## 畫布與 page

同一份畫布用 page 分專案，各 page 的畫板原始檔放在對應的 `design/<專案>/source/`：

| page | 連結 | 畫板檔名 | repo 資料夾 |
| --- | --- | --- | --- |
| mock-sentry | `#page-dcb81aee8d83` | 無前綴（`Main.dc.html`、`Event.dc.html`…） | `design/mock-sentry/` |
| 華容道 | `#page-huarongdao` | `Hrd*.dc.html` | [`design/huarongdao/`](../huarongdao/README.md) |
| storefront | `#page-storefront` | `Sf*.dc.html` | [`design/storefront/`](../storefront/README.md) |
| Session 紀錄 | `#page-sessions` | `Sv*.dc.html` | [`design/sessions/`](../sessions/README.md) |

畫布的檔案都在同一層（`project/<檔名>`），所以檔名用前綴區分專案；`canvas.json` 的每個畫板與便利貼都有 `page` 欄位。新增專案的 page 時，沿用「現況」與「改善建議（未實作）」分開的排法。

## 畫板與對應的程式

設計稿上的畫面（左側）與元件（右側「元件」區塊）：

| 畫板 | `source/` 檔案 | 實作 |
| --- | --- | --- |
| 儀表板 | `Main.dc.html` | `mock-sentry/src/views/DashboardView.vue`、`components/TimelineChart.vue` |
| Issues 列表 | `Issues.dc.html` | `views/IssuesView.vue`、`components/Sparkline.vue` |
| Issue 詳情（事件、Breadcrumbs、Session Replay、Logs 上下排列） | `Event.dc.html` | `views/IssueView.vue`、`components/StackTrace.vue`、`components/ReplayPlayer.vue` |
| 完整紀錄抽屜（完整紀錄／原始 JSON） | `Drawer.dc.html` | `components/RecordsDrawer.vue` |
| 按鈕 | `Buttons.dc.html` | `src/style.css` 的 `.btn`、`.btn--primary`、`.btn--danger`、`.btn--icon` |
| 標籤與狀態 | `Badges.dc.html` | `.level--*`、`.src--*`、`.count-badge`、`.tag`、`App.vue` 的即時狀態 |
| 表單 | `Inputs.dc.html` | `.input--search`、`.chip`、`.segmented`、`.check` |
| 分頁與導覽 | `Navigation.dc.html` | `App.vue` 的主選單、`.crumb-nav`、Issue 頁的 `.section-tabs` |
| 下拉選單 | `Dropdown.dc.html` | `.select`、`.inline-field` |
| 卡片與資料列 | `Cards.dc.html` | `.tile`、`.issue-stats`、`.replay-card`、`.timeline__row` |

## 實作和設計稿不同的地方

- **播放器**：沿用 rrweb-player 內建的播放列（播放、速度、略過閒置），沒有做設計稿裡附錯誤標記的自訂進度條；「跳到錯誤」與操作時間軸有實作。
- **下拉選單展開後的樣子**：畫面上用的是原生 `<select>`，展開的清單由瀏覽器決定；設計稿「下拉選單」畫板的展開樣式（色點、數量、打勾）沒有實作。
- **範例數據**：設計稿裡的數字（21 筆事件、6 位使用者等）是示範用，實際畫面顯示 mock-sentry 收到的資料。
- **出錯位置的行號**：和設計稿一樣顯示原始碼的 `src/App.vue:87`（mock-sentry 接收時用 source map 換回原始位置，見 `server/sourcemaps.js`）。Stack Trace 的檔名另有滑過時顯示的提示「建置後的位置：…」（瀏覽器實際回報的行號），設計稿沒有這個提示。

## 更新設計稿時

1. 在設計稿上修改。
2. 從 Share › Export 匯出新的圖片，取代 `export/` 裡同名的檔案。
3. 用 Artifact 工具讀回畫布的 `project/*` 檔案：無前綴的 `*.dc.html` 與 `canvas.json` 更新到這裡的 `source/`，`Hrd*`、`Sf*`、`Sv*` 分別更新到 `design/huarongdao/source/`、`design/storefront/source/`、`design/sessions/source/`。
4. 介面也跟著改的話，更新上面的對應表與「實作和設計稿不同的地方」，並用 `npm run compare` 擷取改版前後截圖。
