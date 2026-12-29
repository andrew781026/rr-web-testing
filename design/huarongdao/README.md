# 華容道設計稿

華容道（`huarongdao/`）畫面的設計稿（2026-12），記錄**目前實作的樣子**，另外把改善建議和現況分開列出。畫在與 mock-sentry 共用的 Claude Design 畫布裡的「華容道」page。

- **設計稿**：<https://claude.ai/artifact/DwaVittcJU6upF49fvfhMZ#page-huarongdao>（只有擁有者與被分享的人打得開，其他人請看 `export/` 的圖片）
- 畫布的 page 結構與共用規則見 [`../mock-sentry/README.md`](../mock-sentry/README.md) 的「畫布與 page」。

## 資料夾

| 路徑 | 內容 |
| --- | --- |
| `export/` | 從設計稿匯出的圖片（Share › Export），GitHub 上直接檢視；檔名建議見 `export/README.md` |
| `source/` | 這個 page 的畫板原始檔（`Hrd*.dc.html`）。畫布的索引 `canvas.json` 只有一份，放在 `../mock-sentry/source/canvas.json`。這是 Design 畫布的格式，要在畫布裡才顯示得出來，不要手改 |

## 畫板與對應的程式

| 畫板 | `source/` 檔案 | 實作 |
| --- | --- | --- |
| 初始（步數 0、未選取、方向鍵停用） | `HrdInitial.dc.html` | `huarongdao/src/App.vue`、`src/game/board.ts` 的 `createInitialPieces()`（橫刀立馬） |
| 選取棋子（關羽藍框、方向鍵可用） | `HrdSelected.dc.html` | `App.vue` 的 `select()`、`.piece--selected`、`aria-pressed` |
| 無法移動（橙色提示「關羽 無法往該方向移動」） | `HrdBlocked.dc.html` | `App.vue` 的 `move()` → `notice`、`.notice` |
| 已回報狀態（「已送出狀態回報」） | `HrdReported.dc.html` | `App.vue` 的 `reportState()` |
| 過關（曹操在出口上方、綠字「過關！」、過關橫幅「恭喜破關」「共 N 步」「再玩一次」，棋子與空格停用、曹操以外變淡） | `HrdSolved.dc.html` | `App.vue` 的 `solved`、`.banner`、`.board--solved`、`board.ts` 的 `isSolved()` |
| 過關（深色模式） | `HrdDark.dc.html` | `style.css` 的 `@media (prefers-color-scheme: dark)` token |
| 華容道元件（棋子尺寸、選取、過關後停用、空格、鍵盤聚焦與「選取＋聚焦」、44px 方向鍵與工具按鈕、狀態列、出口、過關橫幅淺／深色、淺色與深色色票） | `HrdComponents.dc.html` | `huarongdao/src/style.css` |

各畫板的盤面都畫出空格（`button.cell`，透明）、狀態列標了 `role="status"`、提示文案為「把曹操移到底部的出口即過關。」。「送出測試錯誤」按下後畫面不會改變（錯誤由 Sentry 的 Vue errorHandler 送到 mock-sentry），所以沒有另畫一張。

## 設計稿和實作不同的地方

- **字型**：程式用 `system-ui, 'Segoe UI', 'Microsoft JhengHei'`；畫布為了匯出一致，另外載入 Noto Sans TC 當備援，各平台的字形可能略有不同。
- **過關畫板**：步數寫成 `N`、其他棋子的排列是示意，實際依玩家操作而定。
- **出口**：程式的 `.exit` 有 `margin-top: -12px` 貼齊盤面，設計稿直接把出口接在盤面下方，看起來相同。
- **鍵盤聚焦與 Tab 順序**（PR #52 實作）：盤面的 DOM／Tab 順序依閱讀順序（棋子與空格交錯）；鍵盤聚焦是元素內側 3px 虛線框（`::after`、`inset: 4px`），棋子上黑色、空格上白色（token `--focus-on-piece`／`--focus-on-board`），和不變的選取藍色實線外框不同，兩者可同時出現。移動後的焦點依操作方式而定：按畫面上的 ↑←↓→ 按鈕移動時，焦點留在該按鈕上，可以連續按；從空格按 Enter／Space 移動，或聚焦在棋子上時按鍵盤方向鍵移動，焦點會移到被移動的棋子（空格按鈕移動後會消失）。過關後焦點移到「再玩一次」。元件畫板已依此畫出空格聚焦、棋子聚焦與「選取＋聚焦」；狀態畫板沒有畫聚焦。
- **深色模式**：只畫了「過關」一張畫板與元件的深色色票、橫幅；其他狀態套用同一組 token。

## 改善建議（已實作）

畫布上「改善建議（已實作，2026-12）」標題下的綠色便利貼，都已在程式實作，畫板也已更新：

1. **觸控大小**：方向鍵與工具按鈕 `min-width`／`min-height` 為 44px（`style.css` 的 `--touch`）。
2. **鍵盤與報讀**：空格改成 `button`（可用 Tab 聚焦、Enter／Space 移動，`aria-label`「空格（第 N 欄、第 M 列）」）；選取中的棋子有 `aria-pressed`；狀態列是 `role="status"` + `aria-live="polite"`。
3. **文案**：提示改成「把曹操移到底部的出口即過關」。
4. **過關後**：顯示過關橫幅與「再玩一次」（記錄 `game.reset`「再玩一次」，焦點自動移到按鈕），棋子與空格停用。
5. **深色模式**：依系統的 `prefers-color-scheme` 切換。

另有一張灰色便利貼記錄鍵盤聚焦樣式與 Tab 順序（見上一節、PR #52）。

## 更新設計稿時

1. 在畫布的「華容道」page 修改。
2. 從 Share › Export 匯出圖片，放到 `export/`。
3. 用 Artifact 工具讀回畫布的 `project/Hrd*.dc.html` 更新 `source/`，`project/canvas.json` 更新到 `../mock-sentry/source/canvas.json`。
4. 介面也跟著改的話，更新上面的對應表與差異。
