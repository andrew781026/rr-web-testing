import type { Session } from '../types'
import { fromMinutes, minutesBetween, toMinutes } from './time'

const round1 = (n: number) => Math.round(n * 10) / 10

/** 時間在 [start, end] 之間的百分比位置（超出範圍時夾在 0–100） */
export function percentAt(time: string, start: string, end: string): number {
  const total = minutesBetween(start, end)
  if (total <= 0) return 0
  const p = (minutesBetween(start, time) / total) * 100
  return round1(Math.min(100, Math.max(0, p)))
}

/** 平均分佈的 n 個刻度（含頭尾） */
export function axisTicks(start: string, end: string, n = 5): string[] {
  const s = toMinutes(start)
  const total = minutesBetween(start, end)
  if (n < 2 || total <= 0) return [start]
  return Array.from({ length: n }, (_, i) => fromMinutes(s + (total * i) / (n - 1)))
}

export interface Pin {
  n: number
  left: number
}
export interface Lane {
  n: number
  role: string
  left: number
  width: number
  /** 執行中：右端開放 */
  open: boolean
  /** 已停止：結束處的標記位置 */
  stopAt?: number
}
export interface BranchBar {
  name: string
  left: number
  width: number
}
export interface Timeline {
  pins: Pin[]
  lanes: Lane[]
  branches: BranchBar[]
  ticks: string[]
}

export function buildTimeline(s: Session): Timeline {
  const { start, end } = s
  const at = (t: string) => percentAt(t, start, end)
  const pins = s.turns.filter((t) => t.time).map((t) => ({ n: t.n, left: at(t.time) }))
  const lanes = s.agents
    .filter((a) => a.start)
    .map((a) => {
      const left = at(a.start)
      const open = a.status === 'running' || !a.end
      const right = open ? 100 : at(a.end!)
      // 寬度由原始分鐘數計算，避免兩個四捨五入的值相減產生誤差
      const total = minutesBetween(start, end)
      const width = open ? 100 - left : total > 0 ? (minutesBetween(a.start, a.end!) / total) * 100 : 0
      return {
        n: a.n,
        role: a.role,
        left,
        width: round1(Math.max(0.8, Math.min(width, 100 - left))),
        open,
        ...(a.status === 'stopped' && a.end ? { stopAt: right } : {}),
      }
    })
  const branches = s.branches.map((b, i) => {
    const left = at(b.from)
    const next = s.branches[i + 1]
    const right = next ? at(next.from) : 100
    // 相鄰的分支之間留一點空隙
    return { name: b.name, left: i ? round1(left + 0.3) : left, width: round1(Math.max(0.5, right - left - (next ? 0.5 : 0) - (i ? 0.3 : 0))) }
  })
  return { pins, lanes, branches, ticks: axisTicks(start, end) }
}
