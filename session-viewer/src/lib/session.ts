import type { Agent, Item, Session, Tool, ToolGroup, Turn } from '../types'
import { formatDuration, minutesBetween, toMinutes } from './time'

export type ParseResult = { ok: true; session: Session; warnings: string[] } | { ok: false; error: string }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isTime = (v: unknown) => typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v)

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v))
const TEXT_FIELDS = ['text', 'title', 'name', 'prefix', 'suffix', 'description', 'request', 'result'] as const

/** 文字欄位一律轉成字串；ToolGroup 的 tools 一律是陣列，避免奇怪的輸入讓畫面出錯 */
function normalize<T extends Record<string, unknown>>(it: T): T {
  const o: Record<string, unknown> = { ...it }
  for (const k of TEXT_FIELDS) if (k in o && typeof o[k] !== 'string') o[k] = str(o[k])
  for (const k of ['command', 'output', 'diff'] as const) if (o[k] != null && typeof o[k] !== 'string') o[k] = str(o[k])
  if (o.kind === 'tool' && typeof o.title !== 'string') o.title = ''
  if (o.kind === 'tool' && typeof o.name !== 'string') o.name = 'Tool'
  if (o.kind === 'tools') o.tools = Array.isArray(o.tools) ? o.tools.filter(isObj).map((t) => normalize({ ...t, kind: 'tool' })) : []
  return o as T
}

/** 把 JSON 文字解析成 Session；格式不對時回傳中文錯誤訊息，不丟例外 */
export function parseSessionText(text: string): ParseResult {
  if (!text.trim()) return { ok: false, error: '檔案是空的。' }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: '不是有效的 JSON 檔，請選擇 export-session.mjs 匯出的 session.json。' }
  }
  return parseSession(data)
}

/** 檢查結構並補上預設值；缺少的 agent 等不致命的問題放進 warnings */
export function parseSession(data: unknown): ParseResult {
  if (!isObj(data)) return { ok: false, error: '格式錯誤：最外層應該是物件。' }
  if (data.format !== 'claude-session') return { ok: false, error: '這不是 session 紀錄檔（缺少 format: "claude-session"）。' }
  if (data.version !== 1) return { ok: false, error: `不支援的版本：${String(data.version)}（目前只支援 1）。` }
  if (!Array.isArray(data.turns)) return { ok: false, error: '格式錯誤：缺少 turns 陣列。' }
  if (data.agents !== undefined && !Array.isArray(data.agents)) return { ok: false, error: '格式錯誤：agents 應該是陣列。' }
  for (const key of ['start', 'end'] as const) {
    if (data[key] !== undefined && data[key] !== '' && !isTime(data[key])) return { ok: false, error: `格式錯誤：${key} 應為 HH:MM。` }
  }
  const warnings: string[] = []
  const agents: Agent[] = []
  for (const [i, a] of ((data.agents as unknown[]) ?? []).entries()) {
    if (!isObj(a) || typeof a.n !== 'number') {
      warnings.push(`第 ${i + 1} 個 agent 格式錯誤，已略過。`)
      continue
    }
    agents.push({
      role: 'general-purpose',
      title: `Agent #${a.n}`,
      status: 'done',
      background: false,
      model: '',
      agentId: '',
      start: '',
      toolCount: 0,
      prompt: '',
      thread: [],
      steps: [],
      ...(a as object),
    } as unknown as Agent)
    const last = agents[agents.length - 1]
    if (!Array.isArray(last.thread)) last.thread = []
    if (!Array.isArray(last.steps)) last.steps = []
    last.thread = (last.thread as unknown[]).filter(isObj).map((e) => ({ ...e, text: str(e.text) })) as unknown as Agent['thread']
    last.steps = (last.steps as unknown[]).filter((s) => isObj(s) && typeof s.kind === 'string').map((s) => normalize(s as Record<string, unknown>)) as unknown as Agent['steps']
    last.prompt = str(last.prompt)
    last.title = str(last.title) || `Agent #${last.n}`
  }
  const nums = new Set(agents.map((a) => a.n))
  const turns: Turn[] = []
  for (const [i, t] of (data.turns as unknown[]).entries()) {
    if (!isObj(t) || !Array.isArray(t.items)) {
      warnings.push(`第 ${i + 1} 個要求格式錯誤，已略過。`)
      continue
    }
    const items = (t.items as unknown[]).filter((it) => isObj(it) && typeof it.kind === 'string').map((it) => normalize(it as Record<string, unknown>)) as unknown as Item[]
    for (const it of items) {
      if (it.kind === 'agent' && !nums.has(it.agent)) warnings.push(`第 ${i + 1} 個要求交辦的 agent #${it.agent} 不在紀錄裡。`)
    }
    const turn = { n: turns.length + 1, time: '', status: 'done', request: '', result: '', ...(t as object), items } as Turn
    turn.request = str(turn.request)
    turn.result = str(turn.result)
    turns.push(turn)
  }
  const session = {
    id: '',
    title: '未命名的 session',
    date: '',
    start: '',
    end: '',
    exportedAt: '',
    claudeCodeVersion: '',
    branches: [],
    ...data,
    turns,
    agents,
  } as unknown as Session
  if (!Array.isArray(session.branches)) session.branches = []
  session.title = str(session.title) || '未命名的 session'
  return { ok: true, session, warnings }
}

/** 會改檔案的工具：單獨顯示，不合併（差異要一眼看得到） */
export const UNGROUPED_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit'])

/** 連續 min 個以上的工具呼叫合成一組；Write／Edit 不合併，已經是 ToolGroup 的保持原樣 */
export function groupTools<T extends { kind: string }>(items: (T | Tool)[], min = 3): (T | Tool | ToolGroup)[] {
  const out: (T | Tool | ToolGroup)[] = []
  let run: Tool[] = []
  const flush = () => {
    if (run.length >= min) out.push({ kind: 'tools', tools: run })
    else out.push(...run)
    run = []
  }
  for (const it of items) {
    if (it.kind === 'tool' && !UNGROUPED_TOOLS.has((it as Tool).name)) run.push(it as Tool)
    else {
      flush()
      out.push(it)
    }
  }
  flush()
  return out
}

/** 群組的工具名稱（依出現順序不重複） */
export function groupNames(g: ToolGroup): string[] {
  return [...new Set(g.tools.map((t) => t.name))]
}

export function groupErrors(g: ToolGroup): number {
  return g.tools.filter((t) => t.error).length
}

/** 一串項目裡的工具呼叫數（群組算裡面的個數） */
export function countTools(items: { kind: string }[]): number {
  let n = 0
  for (const it of items) {
    if (it.kind === 'tool') n++
    else if (it.kind === 'tools') n += (it as ToolGroup).tools.length
  }
  return n
}

export interface Stats {
  turns: number
  agents: number
  running: number
  stopped: number
  failed: number
  mainTools: number
  agentTools: number
  duration: string
}

export function sessionStats(s: Session): Stats {
  const mainTools = s.turns.reduce((sum, t) => sum + countTools(t.items), 0)
  const agentTools = s.agents.reduce((sum, a) => sum + (a.toolCount || 0), 0)
  let duration = '—'
  try {
    duration = formatDuration(minutesBetween(s.start, s.end))
  } catch {
    /* 沒有時間 */
  }
  return {
    turns: s.turns.length,
    agents: s.agents.length,
    running: s.agents.filter((a) => a.status === 'running').length,
    stopped: s.agents.filter((a) => a.status === 'stopped').length,
    failed: s.agents.filter((a) => a.status === 'failed').length,
    mainTools,
    agentTools,
    duration,
  }
}

/** 「Subagent · 1 執行中、1 已停止」的說明 */
export function agentStatLabel(st: Stats): string {
  const parts = [
    st.running && `${st.running} 執行中`,
    st.stopped && `${st.stopped} 已停止`,
    st.failed && `${st.failed} 失敗`,
  ].filter(Boolean)
  return parts.length ? `Subagent · ${parts.join('、')}` : 'Subagent'
}

/** agent 編號 → 在哪個要求裡交辦（找不到時為 undefined） */
export function agentTurns(s: Session): Map<number, number> {
  const m = new Map<number, number>()
  for (const t of s.turns) for (const it of t.items) if (it.kind === 'agent' && !m.has(it.agent)) m.set(it.agent, t.n)
  return m
}

/** 沒有交辦位置的 agent（孤兒 agent 檔） */
export function orphanAgents(s: Session): Agent[] {
  const placed = agentTurns(s)
  return s.agents.filter((a) => !placed.has(a.n))
}

export function agentDuration(a: Agent): string {
  if (!a.start) return ''
  if (!a.end) return `${a.start} 起`
  try {
    return `${a.start}–${a.end}（${formatDuration(minutesBetween(a.start, a.end))}）`
  } catch {
    return `${a.start}–${a.end}`
  }
}

/** 依時間排序用；非法時間排最後 */
export function safeMinutes(t: string | undefined): number {
  try {
    return t ? toMinutes(t) : Number.POSITIVE_INFINITY
  } catch {
    return Number.POSITIVE_INFINITY
  }
}
