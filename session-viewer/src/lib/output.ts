/** 超過這個行數的結果預設收合 */
export const COLLAPSE_LINES = 20
/** 收合的錯誤結果先顯示的行數 */
export const ERROR_PREVIEW_LINES = 14

const TRUNCATED_RE = /\n…（已截斷，原長 (\d+) 字元）$/

export interface OutputInfo {
  /** 去掉截斷提示後的內容 */
  text: string
  lineCount: number
  collapsed: boolean
  lastLine: string
  /** 錯誤結果收合時先顯示的前幾行 */
  preview: string
  /** 匯出時被截斷：原本的字元數 */
  truncatedFrom?: number
}

export function summarizeOutput(output: string, isError = false): OutputInfo {
  const m = TRUNCATED_RE.exec(output)
  const text = m ? output.slice(0, m.index) : output
  const lines = text.replace(/\n+$/, '').split('\n')
  const lineCount = text ? lines.length : 0
  const collapsed = lineCount > COLLAPSE_LINES
  const lastLine = [...lines].reverse().find((l) => l.trim()) ?? ''
  return {
    text,
    lineCount,
    collapsed,
    lastLine: lastLine.trim(),
    preview: isError && collapsed ? lines.slice(0, ERROR_PREVIEW_LINES).join('\n') : text,
    ...(m ? { truncatedFrom: Number(m[1]) } : {}),
  }
}

export interface DiffLine {
  type: 'add' | 'del' | 'ctx'
  text: string
}

/** 「+ 」「- 」開頭的差異行 */
export function parseDiff(diff: string): DiffLine[] {
  return diff.split('\n').map((l) => ({ type: l.startsWith('+') ? 'add' : l.startsWith('-') ? 'del' : 'ctx', text: l }))
}

export function diffStats(diff: string): { add: number; del: number } {
  const lines = parseDiff(diff)
  return { add: lines.filter((l) => l.type === 'add').length, del: lines.filter((l) => l.type === 'del').length }
}
