// Session 紀錄的 JSON 格式（format: "claude-session", version: 1）。
// docs/sessions/export-session.mjs 會在 Markdown 之外另寫一份 session.json（由 docs/sessions/session-json.mjs 產生），
// 檢視器讀的就是它；src/data/sample.ts 是同格式的合成範例。格式說明見 docs/sessions/README.md。
// 時間一律寫成當天的 "HH:MM"。

/** 已知角色：pg、qa、designer、pm、researcher、general-purpose；其他字串以 general-purpose 的樣式顯示 */
export type Role = string

/** done 完成、failed 失敗、running 執行中、stopped 已停止（agent 被要求停止）、interrupted 已中斷（使用者按下中斷） */
export type Status = 'done' | 'failed' | 'running' | 'stopped' | 'interrupted'

export interface Tool {
  kind: 'tool'
  name: string
  /** 摘要列顯示的標題，例如檔名或指令描述 */
  title: string
  /** Bash 的指令 */
  command?: string
  /** 工具結果；undefined 表示沒有結果（例如被中斷） */
  output?: string
  /** Edit 的差異（每行以 '+ ' 或 '- ' 開頭） */
  diff?: string
  /** Write 新檔的行數 */
  newFileLines?: number
  /** Read 讀了幾行 */
  readLines?: number
  error?: boolean
}

/** 連續的多個工具呼叫合成一列（「3 個工具呼叫」），展開後列出各個呼叫 */
export interface ToolGroup {
  kind: 'tools'
  tools: Tool[]
}

export type MarkerIcon = 'send' | 'done' | 'stop' | 'interrupt' | 'clear'

export type Item =
  | { kind: 'user'; time: string; text: string }
  | { kind: 'assistant'; time: string; text: string }
  | Tool
  | ToolGroup
  | { kind: 'agent'; agent: number }
  | { kind: 'notify'; time: string; text: string }
  | {
      kind: 'marker'
      icon: MarkerIcon
      time?: string
      /** 文字；有 agent 時，連結插在 prefix 與 suffix 之間 */
      prefix?: string
      agent?: number
      suffix?: string
      /** icon 為 clear 時顯示的指令 */
      command?: string
    }
  | { kind: 'system'; text: string }
  /** 交辦了 subagent，但匯出時找不到它的紀錄檔 */
  | { kind: 'missing-agent'; time?: string; description: string }

export interface Turn {
  n: number
  time: string
  status: Status
  /** 目錄與總覽表用的要求全文（目錄會截斷） */
  request: string
  /** 總覽表的結果摘要 */
  result: string
  items: Item[]
}

export type ThreadEntry =
  | { kind: 'message'; time: string; quote?: string; text: string }
  | { kind: 'report'; time: string; text: string; incomplete?: boolean }
  | { kind: 'stopped'; time: string; text: string }

export type Step =
  | { kind: 'text'; time: string; text: string }
  | Tool
  | ToolGroup
  | { kind: 'message'; time: string; text: string }
  | { kind: 'report'; time: string; text: string }

export interface Agent {
  n: number
  role: Role
  title: string
  status: Status
  background: boolean
  model: string
  agentId: string
  start: string
  /** 執行中的 agent 沒有結束時間 */
  end?: string
  toolCount: number
  prompt: string
  /** 卡片上列出的訊息與回報 */
  thread: ThreadEntry[]
  /** 抽屜裡的完整過程 */
  steps: Step[]
}

export interface SessionRef {
  id: string
  title: string
  /** 同一個匯出資料夾裡另一段 session 的 session.json 相對路徑（有一起匯出時才有） */
  src?: string
}

export interface BranchSpan {
  name: string
  from: string
}

export interface Session {
  format: 'claude-session'
  version: 1
  id: string
  title: string
  date: string
  start: string
  end: string
  exportedAt: string
  claudeCodeVersion: string
  branches: BranchSpan[]
  prev?: SessionRef
  next?: SessionRef
  turns: Turn[]
  agents: Agent[]
}
