import type { Status } from '../types'

export const ROLES: Record<string, { cls: string; label: string }> = {
  pg: { cls: 'r-pg', label: '程式設計師 · 實作、git／PR' },
  qa: { cls: 'r-qa', label: '測試與驗收' },
  designer: { cls: 'r-des', label: '介面與設計稿' },
  pm: { cls: 'r-pm', label: '需求、TODO、issue' },
  researcher: { cls: 'r-res', label: '查資料（唯讀）' },
  'general-purpose': { cls: 'r-gen', label: '其他一般任務' },
}

/** 角色徽章的 class；不認識的角色用 general-purpose 的樣式 */
export function roleClass(role: string): string {
  return ROLES[role]?.cls ?? 'r-gen'
}

export function roleLabel(role: string): string {
  return ROLES[role]?.label ?? '其他一般任務'
}

export const STATUS_LABEL: Record<Status, string> = {
  done: '完成',
  failed: '失敗',
  running: '執行中',
  stopped: '已停止',
  interrupted: '已中斷',
}

export const STATUS_CLASS: Record<Status, string> = {
  done: 'done',
  failed: 'failed',
  running: 'running',
  stopped: 'stop',
  interrupted: 'stop',
}

export function statusLabel(s: string): string {
  return STATUS_LABEL[s as Status] ?? s
}
export function statusClass(s: string): string {
  return STATUS_CLASS[s as Status] ?? 'done'
}
