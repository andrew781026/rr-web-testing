/** "HH:MM" → 當天的分鐘數；格式不對時丟出錯誤 */
export function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim())
  if (!m) throw new Error(`時間格式錯誤：${hhmm}`)
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) throw new Error(`時間格式錯誤：${hhmm}`)
  return h * 60 + min
}

/** 分鐘數 → "HH:MM" */
export function fromMinutes(total: number): string {
  const t = ((Math.round(total) % 1440) + 1440) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

/** 兩個時間之間的分鐘數（跨午夜時加一天） */
export function minutesBetween(start: string, end: string): number {
  const d = toMinutes(end) - toMinutes(start)
  return d < 0 ? d + 1440 : d
}

/** 分鐘數 → 「1 小時 12 分」「24 分」 */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} 分`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h} 小時 ${m} 分` : `${h} 小時`
}
