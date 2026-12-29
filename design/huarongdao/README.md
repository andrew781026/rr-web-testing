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
| 選取棋子（關羽藍框、方向鍵可用） | `HrdSelected.dc.html` | `App.vue` 的 `select()`、`.piece--selected` |
| 無法移動（橙色提示「關羽 無法往該方向移動」） | `HrdBlocked.dc.html` | `App.vue` 的 `move()` → `notice`、`.notice` |
| 已回報狀態（「已送出狀態回報」） | `HrdReported.dc.html` | `App.vue` 的 `reportState()` |
| 過關（曹操在出口上方、綠字「過關！」） | `HrdSolved.dc.html` | `App.vue` 的 `solved`、`board.ts` 的 `isSolved()`、`.win` |
| 華容道元件（棋子四種尺寸與選取、方向鍵、工具按鈕、狀態列、出口、色票） | `HrdComponents.dc.html` | `huarongdao/src/style.css` |

「送出測試錯誤」按下後畫面不會改變（錯誤由 Sentry 的 Vue errorHandler 送到 mock-sentry），所以沒有另畫一張。

## 設計稿和實作不同的地方

- **字型**：程式用 `system-ui, 'Segoe UI', 'Microsoft JhengHei'`；畫布為了匯出一致，另外載入 Noto Sans TC 當備援，各平台的字形可能略有不同。
- **過關畫板**：步數寫成 `N`、其他棋子的排列是示意，實際依玩家操作而定。
- **空格**：程式在空格放了可點擊的 `button.cell`（`data-sentry-id="cell-x-y"`、`aria-label`，滑過或鍵盤聚焦時變亮），設計稿只畫出盤面底色，沒有畫滑過與聚焦狀態。
- **深色模式**：程式依 `prefers-color-scheme` 提供深色配色（`style.css` 的 token），設計稿沒有畫。
- **按鈕尺寸**：程式的方向鍵與工具按鈕至少 44×44px（觸控建議），比設計稿的 32–36px 高。
- **提示文案**：程式改成「把曹操移到底部的出口即過關」，設計稿仍是「讓曹操從底部出口離開即過關」。
- **過關**：程式在狀態列「過關！」下方多了過關橫幅（「恭喜破關」、步數、「再玩一次」按鈕 `data-sentry-id="play-again"`），棋子停用（預設游標、變淡），設計稿的「過關」畫板沒有畫橫幅。

## 改善建議（已實作）

畫布上「改善建議（未實作）」標題下的橘色便利貼，已在程式實作（畫布的便利貼與畫板尚未更新，見上一節的差異）：

1. **觸控大小**：方向鍵與工具按鈕 `min-width`／`min-height` 為 44px（`style.css` 的 `--touch`）。
2. **鍵盤與報讀**：空格改成 `button`（可用 Tab 聚焦、Enter／Space 移動，`aria-label`「空格（第 N 欄、第 M 列）」）；選取中的棋子有 `aria-pressed`；狀態列是 `role="status"` + `aria-live="polite"`。
3. **文案**：提示改成「把曹操移到底部的出口即過關」。
4. **過關後**：顯示過關橫幅與「再玩一次」（記錄 `game.reset`「再玩一次」，焦點自動移到按鈕），棋子與空格停用。
5. **深色模式**：依系統的 `prefers-color-scheme` 切換。

## 更新設計稿時

1. 在畫布的「華容道」page 修改。
2. 從 Share › Export 匯出圖片，放到 `export/`。
3. 用 Artifact 工具讀回畫布的 `project/Hrd*.dc.html` 更新 `source/`，`project/canvas.json` 更新到 `../mock-sentry/source/canvas.json`。
4. 介面也跟著改的話，更新上面的對應表與差異。
