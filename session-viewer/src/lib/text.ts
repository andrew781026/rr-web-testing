// 行內文字的切分：反引號行內程式碼、去識別化的值（<email>、<tmp>、<redacted>、行首的 ~/），
// 以及搜尋關鍵字的標示。

export type RedactKind = 'email' | 'home' | 'tmp' | 'token' | 'secret'

export const REDACT_LABEL: Record<RedactKind, string> = {
  email: '已去識別化：email',
  home: '已去識別化：家目錄',
  tmp: '已去識別化：暫存目錄',
  token: '已去識別化：token',
  secret: '已去識別化：密鑰',
}

export type Segment =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'redacted'; value: string; kind: RedactKind }

// NAME=<redacted>（NAME 含 TOKEN 時算 token）、<redacted>、<email>、<tmp>、行首或空白後的 ~（後接 / 或結尾）
const REDACT_RE = /([A-Z][A-Z0-9_]*=)?<redacted>|<email>|<tmp>|(?<=^|[\s(（'"])~(?=\/|$|\s)/g

/** 只切出去識別化的值（給 pre 與行內程式碼內部使用） */
export function splitRedactions(text: string): Segment[] {
  const out: Segment[] = []
  let last = 0
  for (const m of text.matchAll(REDACT_RE)) {
    const idx = m.index ?? 0
    if (idx > last) out.push({ type: 'text', value: text.slice(last, idx) })
    const v = m[0]
    let kind: RedactKind
    if (v === '<email>') kind = 'email'
    else if (v === '<tmp>') kind = 'tmp'
    else if (v === '~') kind = 'home'
    else if (m[1] && /TOKEN/.test(m[1])) kind = 'token'
    else if (m[1]) {
      // API_KEY=<redacted>：名稱留在文字裡，只把值標成密鑰
      out.push({ type: 'text', value: m[1] })
      out.push({ type: 'redacted', value: '<redacted>', kind: 'secret' })
      last = idx + v.length
      continue
    } else kind = 'secret'
    out.push({ type: 'redacted', value: v, kind })
    last = idx + v.length
  }
  if (last < text.length) out.push({ type: 'text', value: text.slice(last) })
  return out
}

/** 切出行內程式碼與去識別化的值；行內程式碼裡不再切去識別化的值 */
export function tokenize(text: string): Segment[] {
  const out: Segment[] = []
  const parts = text.split(/(`[^`]+`)/)
  for (const part of parts) {
    if (!part) continue
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) out.push({ type: 'code', value: part.slice(1, -1) })
    else out.push(...splitRedactions(part))
  }
  return out
}

export interface Piece {
  text: string
  hit: boolean
}

/** 不分大小寫標出 query 出現的位置；query 為空時整段不標示 */
export function highlight(text: string, query: string): Piece[] {
  const q = query.trim().toLowerCase()
  if (!q) return text ? [{ text, hit: false }] : []
  const lower = text.toLowerCase()
  const out: Piece[] = []
  let from = 0
  for (;;) {
    const i = lower.indexOf(q, from)
    if (i < 0) break
    if (i > from) out.push({ text: text.slice(from, i), hit: false })
    out.push({ text: text.slice(i, i + q.length), hit: true })
    from = i + q.length
  }
  if (from < text.length) out.push({ text: text.slice(from), hit: false })
  return out
}

/** query 在 text 裡出現幾次（不分大小寫、不重疊） */
export function countMatches(text: string, query: string): number {
  return highlight(text, query).filter((p) => p.hit).length
}

/** 字數：去掉空白後的字元數（中英文都算一個） */
export function charCount(text: string): number {
  return [...text.replace(/\s+/g, '')].length
}

/** 截成最多 max 個字元，超過時加上「…」 */
export function truncate(text: string, max: number): string {
  const chars = [...text]
  return chars.length > max ? chars.slice(0, max).join('') + '…' : text
}

// ---- 簡易區塊格式（回報、prompt 用）：段落、「- 」清單、「### 」小標、「| a | b |」表格 ----

export type Block =
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'h'; text: string }
  | { type: 'table'; head: string[]; rows: string[][] }

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim())

export function parseBlocks(src: string): Block[] {
  const blocks: Block[] = []
  const lines = src.replace(/\r\n/g, '\n').split('\n')
  let para: string[] = []
  const flush = () => {
    if (para.length) blocks.push({ type: 'p', text: para.join(' ') })
    para = []
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const t = line.trim()
    if (!t) {
      flush()
    } else if (t.startsWith('### ')) {
      flush()
      blocks.push({ type: 'h', text: t.slice(4) })
    } else if (t.startsWith('- ')) {
      flush()
      const prev = blocks[blocks.length - 1]
      if (prev?.type === 'ul') prev.items.push(t.slice(2))
      else blocks.push({ type: 'ul', items: [t.slice(2)] })
    } else if (t.startsWith('|')) {
      flush()
      const head = cells(t)
      const rows: string[][] = []
      // 第二行若是 |---|---| 分隔線就跳過
      if (lines[i + 1] && /^\s*\|?\s*:?-+/.test(lines[i + 1])) i++
      while (lines[i + 1]?.trim().startsWith('|')) rows.push(cells(lines[++i]))
      blocks.push({ type: 'table', head, rows })
    } else {
      para.push(t)
    }
  }
  flush()
  return blocks
}

/** 區塊裡所有文字（搜尋用） */
export function blocksText(blocks: Block[]): string {
  return blocks
    .map((b) => (b.type === 'ul' ? b.items.join('\n') : b.type === 'table' ? [b.head, ...b.rows].flat().join('\n') : b.text))
    .join('\n')
}
