# Claude Code session 紀錄

這個資料夾保存匯出的 Claude Code session 紀錄（主對話與它交辦的 subagent），方便事後回顧「當時交代了什麼、各 agent 怎麼溝通、做了哪些操作」。紀錄都轉成 Markdown 並去識別化。

> **注意：這個 repo 是公開的（`gh repo view --json visibility` 為 `PUBLIC`）**，`docs/` 底下的檔案任何人都能在 GitHub 上看到，提交前務必照下面的清單檢查。這些紀錄**不會**成為 GitHub Pages 的網頁：Pages 的 `build_type` 是 `workflow`（`gh api repos/{owner}/{repo}/pages`），由 `.github/workflows/release.yml` 的「Publish video to GitHub Pages」job 只把 `pages/` 資料夾（介紹影片頁 `video.html` 與影片）上傳成 artifact 部署，不經過 Jekyll，也不包含 `docs/`。之後若改成從分支（legacy）建置 Pages，請在 repo 根目錄加 `_config.yml` 以 `exclude` 排除 `docs/sessions`（或加 `.nojekyll`）。

> **目前尚未提交任何匯出範例**：第一份試匯出仍含組織 ID、原始 JSONL 片段、其他專案路徑、`~/.claude/settings.json` 全文、已連接的 MCP 清單與本機安裝路徑等資訊，已從 repo 移除。待去識別化規則補強後再提交。

## 匯出

```
node docs/sessions/export-session.mjs --latest --title <主題>
node docs/sessions/export-session.mjs <sessionId> --title <主題>   # 指定 session（可只給開頭幾碼）
node docs/sessions/export-session.mjs --latest --out <資料夾>       # 改輸出位置（預設 docs/sessions）
```

- 在 repo 根目錄執行，不需要 `npm install`（Node 18 以上，沒有任何套件）。
- `--latest`（預設）取這個專案最近修改的 session，通常就是目前這個對話。
- 輸出到 `docs/sessions/YYYY-MM-DD-<主題>/`（沒給 `--title` 時用 session ID 前 8 碼）：
  - `README.md`：主對話。使用者訊息、Claude 的回覆、工具呼叫（名稱與主要參數）與結果；在交辦 subagent 的地方連到對應的 agent 檔，SendMessage 與 subagent 的回報（SubagentHandback）也直接列在對話裡。
  - `agents/<n>-<描述>.md`：每個 subagent 的完整過程，編號依交辦順序，開頭有連回主對話的連結。
  - `session.json`：同一份內容的結構化版本，給 [Session 紀錄檢視器](../../session-viewer/)（`session-viewer/`）開啟，見下方「session.json 與檢視器」。
- 略去的內容：thinking、`<system-reminder>`、skill 內容等系統訊息；背景工作完成通知只留一行。工具結果超過 2000 字元會截斷並註明原長度；Agent 的 prompt 與回報則完整保留。
- 執行完會列出寫入的檔案與各類去識別化的次數。同一個主題重跑會覆寫同一個資料夾。
- `/clear` 之後的對話是新的 session：輸出的開頭會標「接續自 session …」，匯出舊 session 時也會提示之後接續的是哪一個。

只需要主對話時，也可以在 Claude Code 裡輸入 `/export`，直接把目前對話存成文字檔或複製到剪貼簿；它不含 subagent 的過程，也不會去識別化。

## session.json 與檢視器

`export-session.mjs` 在 Markdown 之外會用 `docs/sessions/session-json.mjs` 的 `buildSessionJson` 另寫一份 `session.json`，內容同樣經過下方的去識別化規則（每個字串都套用）。Markdown 的輸出格式不變。

用檢視器開啟：`cd session-viewer && npm install && npm run dev`，開 http://localhost:5176 ，選擇或拖入 `session.json`（只在瀏覽器裡讀取，不上傳）。檢視器只讀 `session.json`，不讀 Markdown，也不會去讀 `~/.claude` 的原始紀錄。

格式（`format: "claude-session"`、`version: 1`，型別定義在 `session-viewer/src/types.ts`；時間都是當地的 `HH:MM`）：

| 欄位 | 內容 |
| --- | --- |
| `id`、`title`、`date`、`start`、`end`、`exportedAt`、`claudeCodeVersion` | session ID 前 8 碼、標題（`--title` 或 AI 標題）、日期與起訖、匯出時間、Claude Code 版本 |
| `branches` | `[{ name, from }]`：`gitBranch` 每次改變記一筆 |
| `prev`／`next` | `/clear` 前後的 session `{ id, title, src? }`；同一個 `--out` 底下已經匯出過時，`src` 是它的 `session.json` 相對路徑 |
| `turns[]` | 每個使用者要求：`n`、`time`、`status`（`done`／`running`：有 agent 匯出時仍在執行／`interrupted`：使用者中斷）、`request`、`result`（最後一段回覆的第一行）、`items[]` |
| `items[]` | `user`、`assistant`、`tool`（`name`、`title`、`command`、`output`、`diff`、`newFileLines`、`readLines`、`error`）、`tools`（`tools[]`，合成一列的工具呼叫）、`agent`（`agent` 編號：交辦位置）、`missing-agent`（交辦了但找不到 agent 檔）、`notify`（背景工作通知）、`marker`（`send`／`done`／`stop`／`interrupt`／`clear`）、`system`（指令輸出、對話壓縮等系統標記） |
| `agents[]` | 每個 subagent：`n`（交辦順序）、`role`（subagent 類型）、`title`、`status`（`done`／`running`／`stopped`；`failed` 目前無法從紀錄判斷，只在手寫資料中出現）、`background`、`model`、`agentId`（前 8 碼）、`start`、`end`（執行中沒有）、`toolCount`、`prompt`、`thread[]`（卡片上的 SendMessage `message`、回報 `report`、停止 `stopped`）、`steps[]`（抽屜裡的完整過程：`text`、`tool`、`message`、`report`） |

對應規則：使用者要求只算真正的使用者訊息（不含 subagent 回報、背景通知、`/` 指令與 skill 等 meta 訊息）；subagent 回報（`origin.kind: peer` 的 handback）放進該 agent 的 `thread`，並在主對話留一行 `marker done`；`SendMessage` 同時記在主對話（`marker send`）與 agent 卡片；`TaskStop` 停掉的 agent 為 `stopped`；找不到交辦位置的 agent 檔仍會列在 `agents`，檢視器會另外列出；工具結果與 Edit 差異超過 2000 字元會截斷並附「…（已截斷，原長 N 字元）」，檢視器據此顯示截斷提示。改格式時請同步修改 `session-json.mjs`、`session-viewer/src/types.ts` 與 `session-viewer/tests/unit/export-json.test.ts`。

## 原始紀錄在哪裡

Claude Code 把紀錄存在使用者目錄，不在 repo 裡（專案資料夾名稱是 repo 路徑把 `/` 等符號換成 `-`）：

| 內容 | 位置 |
| --- | --- |
| 主對話 | `~/.claude/projects/<專案>/<sessionId>.jsonl`（每行一筆 JSON：`user`／`assistant` 訊息、工具呼叫與結果、附件、標題等） |
| subagent | `~/.claude/projects/<專案>/<sessionId>/subagents/agent-<agentId>.jsonl`，同名的 `.meta.json` 記錄描述、類型與交辦時的 `toolUseId`（對應主對話裡 Agent 工具呼叫的 ID） |
| 執行中的暫存 | `/private/tmp/claude-<uid>/<專案>/<sessionId>/tasks/*.output`，subagent 的是指向上面 `subagents/` 的連結，背景指令的是輸出檔；重開機就會清掉，匯出工具不使用 |

主對話裡，subagent 的回報是 `origin.kind` 為 `peer` 的 user 訊息（`handbackReportText`），SendMessage 送到 subagent 後在 agent 檔裡是 `origin.kind` 為 `coordinator` 的訊息。

## 自動去識別化的內容

| 類別 | 規則 | 換成 |
| --- | --- | --- |
| `email` | `git config user.email` 的值，以及任何 email 格式（`noreply@anthropic.com`、`git@github.com` 除外） | `<email>` |
| `home-path` | 家目錄路徑（`os.homedir()`），以及 `~/.claude/projects` 資料夾名稱裡的同一段 | `~` |
| `tmp-path` | `/private/tmp/claude-<uid>/<專案>/<sessionId>`、`/tmp/claude-…` | `<tmp>` |
| token 類 | `ghp_…` 等 GitHub token、`github_pat_…`、`sk-ant-…`、`sk-…`、`xox?-…`（Slack）、`AKIA…`（AWS）、`Bearer …`、私鑰區塊 | `<redacted>` |
| `env-secret` | `…TOKEN`、`…SECRET`、`…PASSWORD`、`…API_KEY`、`…OAUTH…` 後接 `=` 或 `:` 的值（`${{ … }}`、`$VAR` 這類引用不換） | `名稱=<redacted>` |

規則寫在 `export-session.mjs` 的 `RULES`，套用在每一份輸出的全文上，腳本本身不寫死任何個人資料。GitHub 帳號名稱（repo 網址的一部分）、網域與 IP 不會被替換。

## 提交前檢查清單

自動規則只能擋常見格式，提交前請人工看過一次：

- [ ] **個人資訊**：姓名、email、電話、帳號名稱，以及對話中提到的私人事項。
- [ ] **本機設定**：`~/.claude.json`、`~/.claude/settings*.json`、MCP 設定、`gh auth status` 等輸出被讀出來時，裡面可能有 token、組織 ID、其他專案的路徑。
- [ ] **伺服器資訊**：Droplet IP、SSH 主機與使用者、不想公開的網域或內部網址（部署相關的對話特別注意）。
- [ ] **`.env` 與 Secrets**：`.env` 內容（如 `OPENWEATHER_API_KEY`）、GitHub Secrets、`~/.config/claude-loop/env`；規則沒擋到的值要手動換掉。
- [ ] **截斷的結果**：被截斷的地方是否切在敏感內容中間。
- [ ] 快速檢查：`grep -rnE '/Users/|/home/|@gmail|ghp_|sk-ant|BEGIN .*PRIVATE' docs/sessions/<資料夾>`。
- [ ] `{{ … }}`、`{% … %}`（例如 workflow 的 `${{ secrets.X }}`）目前不影響 GitHub Pages（Pages 不經過 Jekyll、不含 `docs/`）；若日後改成分支建置，記得先排除 `docs/sessions`。

有疑慮的內容直接在輸出的 Markdown 裡刪改即可，原始紀錄不會被動到。
