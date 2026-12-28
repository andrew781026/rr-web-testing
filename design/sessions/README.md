# Session 紀錄檢視器設計稿

把 `docs/sessions/` 匯出的 Claude Code session 紀錄（主對話與 subagent）做成網頁檢視器的設計稿（2026-12），程式實作見 PR #39。畫板裡的對話、指令與數字都是合成的範例資料，不是真的 session。畫在與 mock-sentry 共用的 Claude Design 畫布裡的「Session 紀錄」page。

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

## 畫板與對應的程式

| 畫板 | `source/` 檔案 | 實作 |
| --- | --- | --- |
| 時間軸總覽、對話與 agent 卡片（淺色） | `SvMain.dc.html` | `session-viewer/src/App.vue`、`components/SessionHeader.vue`、`components/SessionLink.vue`、`components/SideBar.vue`、`components/Overview.vue`、`components/ItemView.vue`、`components/AgentCard.vue`、`components/Blocks.vue`、`lib/timeline.ts`、`lib/session.ts`、`lib/filter.ts` |
| agent 完整過程抽屜（淺色） | `SvDrawer.dc.html` | `session-viewer/src/components/AgentDrawer.vue`、`components/ToolCall.vue`、`components/ToolGroupView.vue`、`components/CodeBlock.vue` |
| 搜尋與長輸出（深色） | `SvDark.dc.html` | `session-viewer/src/lib/search.ts`、`lib/output.ts`、`lib/text.ts`（去識別化標記的切分）、`lib/theme.ts`、`style.css` 的深色 token |
| 元件狀態（淺色／深色） | `SvStates.dc.html` | `session-viewer/src/components/AgentCard.vue`、`components/StatusPill.vue`、`components/RoleBadge.vue`、`components/RoleIcon.vue`、`lib/roles.ts`、`components/Inline.vue`（`.rd`） |

## 實作和設計稿不同的地方

- **載入畫面**：載入畫面（選擇或拖放 `session.json`、看範例，並說明 `?src=` 網址參數）在 `components/LoadScreen.vue`，頂端列的「開啟其他紀錄」按鈕在 `App.vue`，設計稿沒有對應的畫板。
- **統計數字**：標頭的工具呼叫數等數字由資料計算（`lib/session.ts` 的 `sessionStats`）。設計稿的 31／11／20 本身對不起來；範例資料實際是 34＝主對話 9＋agent 25。
- **工具呼叫合併**：連續的工具呼叫合成「N 個工具呼叫」，但 Write／Edit（含 MultiEdit、NotebookEdit）不合併，讓檔案改動一直看得到（`lib/session.ts` 的 `UNGROUPED_TOOLS`）。
- **失敗狀態**：`failed` 只出現在手寫的範例資料（`?sample=8a41d0e2`，`/clear` 之前的上一段）；`docs/sessions/session-json.mjs` 匯出時只會產生 `done`、`running`、`stopped`。
- **搜尋錯誤輸出**：錯誤輸出收合時先顯示前 14 行；搜尋時若 14 行之後還有符合處，會整段展開（`components/ToolCall.vue`），設計稿維持顯示 14 行。
- **範例行數**：範例的錯誤輸出（「執行全部 e2e 測試」）是 87 行，設計稿寫 86 行。
- **角色徽章一覽**：States 畫板的六種角色徽章一覽沒有對應的畫面；徽章只出現在卡片、抽屜與側欄，未知的角色用 `r-gen` 的配色（`lib/roles.ts`）。
- **已隱藏的系統標記**：側欄「顯示系統標記」旁的「已隱藏 N 筆」只在有系統標記時顯示。
- **第 2 個要求**：設計稿的 Main 畫板對話區沒畫第 2 個要求，實作依 Dark 畫板補上。

## 更新設計稿時

1. 在畫布的「Session 紀錄」page 修改。
2. 從 Share › Export 匯出圖片，放到 `export/`。
3. 用 Artifact 工具讀回畫布的 `project/Sv*.dc.html` 更新 `source/`，`project/canvas.json` 更新到 `../mock-sentry/source/canvas.json`。
4. 介面也跟著改的話，更新上面的對應表與「實作和設計稿不同的地方」。
