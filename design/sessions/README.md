# Session 紀錄檢視器設計稿

把 `docs/sessions/` 匯出的 Claude Code session 紀錄（主對話與 subagent）做成網頁檢視器的設計稿（2026-12），**尚未實作**。畫板裡的對話、指令與數字都是合成的範例資料，不是真的 session。畫在與 mock-sentry 共用的 Claude Design 畫布裡的「Session 紀錄」page。

- **設計稿**：<https://claude.ai/artifact/DwaVittcJU6upF49fvfhMZ#page-sessions>（只有擁有者與被分享的人打得開，其他人請看 `export/` 的圖片）
- 畫布的 page 結構與共用規則見 [`../mock-sentry/README.md`](../mock-sentry/README.md) 的「畫布與 page」。
- 這些畫板原本畫在另一份畫布（「Session 紀錄檢視器」），已整併到共用畫布，檔名加上 `Sv` 前綴。

## 資料夾

| 路徑 | 內容 |
| --- | --- |
| `export/` | 從設計稿匯出的圖片（Share › Export），GitHub 上直接檢視；檔名建議見 `export/README.md` |
| `source/` | 這個 page 的畫板原始檔（`Sv*.dc.html`）。畫布的索引 `canvas.json` 只有一份，放在 `../mock-sentry/source/canvas.json`。這是 Design 畫布的格式，要在畫布裡才顯示得出來，不要手改 |

## 畫板

| 畫板 | `source/` 檔案 | 內容 |
| --- | --- | --- |
| 時間軸總覽、對話與 agent 卡片（淺色） | `SvMain.dc.html` | 標頭、左側搜尋／顯示篩選／使用者要求與 Subagent 目錄、主對話與交辦 agent 的卡片 |
| agent 完整過程抽屜（淺色） | `SvDrawer.dc.html` | 單一 subagent 的交辦 prompt、工具呼叫、SendMessage 與回報（SubagentHandback） |
| 搜尋與長輸出（深色） | `SvDark.dc.html` | 搜尋結果標示、長輸出收合、錯誤輸出、去識別化標記 |
| 元件狀態（淺色／深色） | `SvStates.dc.html` | agent 卡片的完成、失敗、執行中等狀態 |

## 實作

目前沒有對應的程式；`docs/sessions/export-session.mjs` 只輸出 Markdown。要做成檢視器時，程式交給 `pg`，並在這裡補上畫板與程式檔的對應表和差異。

## 更新設計稿時

1. 在畫布的「Session 紀錄」page 修改。
2. 從 Share › Export 匯出圖片，放到 `export/`。
3. 用 Artifact 工具讀回畫布的 `project/Sv*.dc.html` 更新 `source/`，`project/canvas.json` 更新到 `../mock-sentry/source/canvas.json`。
