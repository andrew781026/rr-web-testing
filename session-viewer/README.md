# session-viewer

**Session 紀錄檢視器**：Vite + Vue 3（TS）的單頁工具，開啟 `docs/sessions/export-session.mjs` 匯出的 `session.json`，依時間軸檢視 Claude Code 的主對話、交辦的 subagent、SendMessage／回報與每個工具呼叫。畫面依設計稿「Session 紀錄檢視器」（四張畫板：總覽與對話、agent 完整過程抽屜、深色搜尋與長輸出、元件狀態）實作。

```
npm install
npm run dev          # http://localhost:5176（5173–5175 已被 mock-sentry、huarongdao、storefront 使用）
npm run build        # vue-tsc -b && vite build
npm test             # Vitest：解析器、統計、搜尋、時間軸、session-json.mjs 轉換的單元測試與元件測試
npm run test:smoke   # 需先 build：以 vite preview 啟動 dist/，檢查首頁、資源，並確認 dist/ 沒有本機路徑或 token
                     # 子路徑版：建置與 smoke 都設 VITE_BASE=/session-viewer/（CI 兩種都跑）
```

不接 Sentry、不接後端：檔案只在瀏覽器裡讀取，除了 Google Fonts 不對外發請求。

## 開啟紀錄

1. 在 repo 根目錄匯出：`node docs/sessions/export-session.mjs --latest --title <主題>`，輸出資料夾裡會有 `README.md`、`agents/*.md` 與 **`session.json`**。
2. 開啟檢視器，按「選擇 session.json」或把檔案拖進頁面；也可以按「看範例」看合成的範例（`?sample`）。
3. 檔案放在同一個網站下時，可以用 `?src=<相對路徑>` 直接開啟（只接受同網站的路徑）；前後 session（`/clear` 前後）若一起匯出在同一個資料夾，標頭會出現可點的連結。

格式定義在 `src/types.ts`，由 `docs/sessions/session-json.mjs` 產生，說明見 [`docs/sessions/README.md`](../docs/sessions/README.md#session-json-與檢視器)。格式錯誤、空檔或版本不符時，載入畫面會顯示原因；交辦的 agent 找不到紀錄、或 agent 檔沒有交辦位置時照常顯示，並在標頭列出警告或放到「找不到交辦位置的 subagent」。

## 行為摘要

- **篩選**：「全部／只看對話／只看 agent」、「顯示工具呼叫」、「顯示系統標記」（harness 標記，預設隱藏並顯示已隱藏筆數）、全部展開／收合。
- **搜尋**：按 `/` 聚焦，Enter／↓ 下一個、Shift+Enter／↑ 上一個。範圍是「對話」區塊目前顯示的內容（被篩選掉的不算，總覽表與側欄不算）；抽屜開著時改為只搜抽屜。收合的工具結果、prompt、工具群組有符合時會自動展開。比對不分大小寫、照字面（不是 regex）。
- **長輸出**：超過 20 行預設收合並顯示最後一行；錯誤結果先顯示前 14 行（紅色左條、漸層），「顯示全部 N 行」展開。匯出時超過 2000 字元被截斷的結果會標示原長度。
- **工具呼叫**：連續 3 個以上合成「N 個工具呼叫」，Write／Edit 一律單獨顯示。
- **配色**：頂列「配色」依序切換自動（跟隨系統）→ 淺色 → 深色，記在 `localStorage`（不能用時只在這次瀏覽有效）。

## 檔案

- `src/App.vue`：載入、篩選、搜尋、抽屜與鍵盤操作。
- `src/components/`：`SessionHeader`（標頭與統計）、`Overview`（時間軸與總覽表）、`SideBar`、`ItemView`、`ToolCall`／`ToolGroupView`、`AgentCard`、`AgentDrawer`、`Inline`（行內程式碼、去識別化的值、搜尋標示）。
- `src/lib/`：純函式（`session` 解析與統計、`text` 切分與標示、`output` 長輸出、`timeline`、`filter`、`theme`、`roles`、`time`、`search`）。
- `src/data/sample.ts`：合成的範例 session（與設計稿同一個情境），不是真實紀錄。
