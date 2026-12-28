import type { Agent, Step, ThreadEntry, Tool, ToolGroup } from '../types'
import { countMatches } from './text'

const has = (q: string, ...texts: (string | undefined)[]) => !!q.trim() && texts.some((t) => !!t && countMatches(t, q) > 0)

/** 工具呼叫的內容（標題、指令、結果、差異）是否含有 query */
export function toolMatches(t: Tool, q: string): boolean {
  return has(q, t.title, t.command, t.output, t.diff)
}

/** 工具呼叫「收合起來的內容」是否含有 query（標題在摘要列上，本來就看得到） */
export function toolBodyMatches(t: Tool, q: string): boolean {
  return has(q, t.command, t.output, t.diff)
}

export function groupMatches(g: ToolGroup, q: string): boolean {
  return g.tools.some((t) => toolMatches(t, q))
}

export function threadMatches(entries: ThreadEntry[], q: string): boolean {
  return entries.some((e) => has(q, e.text, e.kind === 'message' ? e.quote : undefined))
}

export function stepMatches(s: Step, q: string): boolean {
  if (s.kind === 'tool') return toolMatches(s, q)
  if (s.kind === 'tools') return groupMatches(s, q)
  return has(q, s.text)
}

export function agentStepsMatch(a: Agent, q: string): boolean {
  return has(q, a.prompt) || a.steps.some((s) => stepMatches(s, q))
}
