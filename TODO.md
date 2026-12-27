# 待辦與未處理的建議

最後更新：2026-12-27。動手前請先確認每一項的現況（`gh pr view`、`git log`），已完成的請刪除。

## 進行中

- **PR #25（`mock-sentry-redesign`）**：依設計稿改版 mock-sentry、更新 e2e、新增 CI 的 `ui-compare` job，CI 已通過。等使用者從設計稿（見 `design/mock-sentry/README.md`）用 Share › Export 匯出圖片放進 `design/mock-sentry/export/`，之後再 commit 並在 README 加上預覽。

## 尚未決定要不要做的建議

1. **介紹影片截圖是舊介面**：`remotion/public/screens/` 仍是改版前的 mock-sentry；重新擷取（`cd e2e && npm run screens`）後，要一併調整 `ScreensScene`、`ReplayScene` 的裁切與捲動參數。
2. **播放器沒有自訂進度條**：Issue 頁沿用 rrweb-player 內建的播放列，設計稿那條附錯誤標記的進度條沒做。
3. **持久化測試偶爾失敗**：`logs-and-storage.spec.ts` 的持久化測試在一次完整執行中失敗過（單獨重跑都通過），可能是重啟伺服器的時序，可改成輪詢。
4. **影片結尾的 `Web Vitals` 標籤**：前面沒有專門介紹，要補需改 `remotion/SCRIPT.md` 口播稿並重產語音。
5. **影片 Replay 畫面只有兩個狀態**：開局與移動兩步後，是一次切換而非連續移動；要更像錄影需多擷取中間狀態的截圖。
6. **claude-loop 新判斷規則未實測**：PR #23 合併後還沒有問答類 issue 跑過，找一個加上 `claude:ready` 確認會變成 `claude:review`。
7. **issue #18 的 label**：已關閉，仍留著 `claude:failed`，可手動移除。
8. **語音聽寫語言**：`~/.claude/settings.json` 的 `"language": "chinese"` 不是支援的聽寫語言（目前用英文），需在 `/config` 選支援的中文設定。
