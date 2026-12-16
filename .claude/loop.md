# 本機 Claude loop：處理標上 `claude:local` 的 GitHub issue

與 `.github/workflows/claude-loop.yml` 使用同一套 label 狀態，但佇列 label 是 `claude:local`（`claude:ready` 留給 GitHub Actions，兩邊不會搶同一個 issue）。每一輪最多處理 **一個** issue，用 label 控制，失敗就停，不自動重試。

## 身份

本機 loop 對 GitHub 的操作預設會顯示成目前 `gh` 登入的人，必須讓讀者一眼看出是 Claude 做的：

- **一律透過 `.claude/loop-as.sh` 執行** `gh` 與 `git commit`／`git push`（例如 `.claude/loop-as.sh gh issue comment …`）。有 `~/.config/claude-loop/env`（bot token）時會自動改用 bot 帳號，沒有就沿用目前的帳號。
- 每輪開始先執行 `.claude/loop-as.sh gh api user --jq .login`，在回報中寫明這一輪以哪個帳號操作。
- 不論用哪個帳號，都要加上標示：
  - **留言**：第一行固定是 `> 🤖 **Claude（本機 /loop）自動產生**，尚未經人工審閱。`
  - **PR**：標題加上前綴 `[Claude] `；內文第一行同上的標示，最後一行是 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`。
  - **commit**：訊息結尾加上 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`。

## 每一輪的步驟

1. **先收尾**：若上一輪有做到一半的 issue（標著 `claude:working`、分支是 `claude/issue-<N>`），先把它完成或判定失敗，不要開新的。
2. **取一個 issue**：`gh issue list --label claude:local --state open --json number,title --limit 1`（編號最小的優先）。
   - 沒有的話，只回一行「佇列是空的」，然後結束這一輪，等待時間拉長（30 分鐘以上）。
3. **認領**：把 `claude:local` 換成 `claude:working`（`.claude/loop-as.sh gh issue edit <N> --remove-label claude:local --add-label claude:working`），避免下一輪重複處理。
4. **實作**：用 `gh issue view <N> --comments` 讀需求，從最新的 `origin/main` 建立分支 `claude/issue-<N>`，依 CLAUDE.md 修改（npm 指令要先 cd 進專案），在受影響的專案跑 `npm run build`（remotion 另跑 `npm run lint`）。
5. **結果**：
   - 成功：commit、`git push -u origin claude/issue-<N>`、`gh pr create --base main`（內文寫 `Closes #<N>` 與驗證方式），label 換成 `claude:review`，最後切回原本的分支。
   - 純審查／評估類的 issue：成果直接以留言交付（不開分支與 PR），label 換成 `claude:review`。
   - 失敗或卡住：label 換成 `claude:failed`，用 `gh issue comment` 說明卡在哪裡、需要什麼，然後停下。不要在同一輪改做別的 issue。

## 控制花費的規則

- 需求不清楚、需要密鑰／付費服務／人為決定，或同一個做法失敗兩次時，**直接判定失敗**，不要繼續嘗試。
- 絕不自己把 `claude:failed` 改回 `claude:local` 或 `claude:ready`；重跑一律由人決定。
- 不 merge PR、不 force push、不動 `main`、不修改 `.github/workflows/` 裡的部署設定（`release.yml`）。
- 開始前若工作目錄有未 commit 的變更，不要動它們：回報一行後結束這一輪。
