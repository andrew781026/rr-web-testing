import type { Item } from '../types'

export type ViewMode = 'all' | 'conversation' | 'agents'

export interface ViewOptions {
  mode: ViewMode
  showTools: boolean
  showSystem: boolean
}

export const VIEW_LABEL: Record<ViewMode, string> = { all: '全部', conversation: '只看對話', agents: '只看 agent' }

/**
 * 「顯示」篩選：
 * - 只看對話：使用者、Claude 的回覆、工具呼叫，以及中斷與指令標記；隱藏 agent 卡片與 agent 相關的標記、背景通知。
 * - 只看 agent：只留 agent 卡片、agent 相關的標記與背景通知。
 * - 工具呼叫由「顯示工具呼叫」控制；harness 系統標記（kind: system）預設隱藏，由「顯示系統標記」控制。
 */
export function isVisible(item: Item, o: ViewOptions): boolean {
  switch (item.kind) {
    case 'system':
      return o.showSystem
    case 'tool':
    case 'tools':
      return o.showTools && o.mode !== 'agents'
    case 'user':
    case 'assistant':
      return o.mode !== 'agents'
    case 'agent':
    case 'missing-agent':
    case 'notify':
      return o.mode !== 'conversation'
    case 'marker':
      return item.agent !== undefined ? o.mode !== 'conversation' : o.mode !== 'agents'
    default:
      return true
  }
}

export function countSystem(items: Item[]): number {
  return items.filter((i) => i.kind === 'system').length
}
