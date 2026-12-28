import { describe, expect, test } from 'vitest'
import { blocksText, charCount, countMatches, highlight, parseBlocks, splitRedactions, tokenize, truncate } from '../../src/lib/text'

describe('tokenize / splitRedactions', () => {
  test('切出行內程式碼', () => {
    expect(tokenize('跑 `npm run build` 通過')).toEqual([
      { type: 'text', value: '跑 ' },
      { type: 'code', value: 'npm run build' },
      { type: 'text', value: ' 通過' },
    ])
  })
  test('辨識各種去識別化的值', () => {
    const segs = splitRedactions('作者 <email>，GH_TOKEN=<redacted>，暫存 <tmp>/out.png，cat ~/.config，API_KEY=<redacted>，<redacted>')
    const red = segs.filter((s) => s.type === 'redacted').map((s) => s.type === 'redacted' && [s.value, s.kind])
    expect(red).toEqual([
      ['<email>', 'email'],
      ['GH_TOKEN=<redacted>', 'token'],
      ['<tmp>', 'tmp'],
      ['~', 'home'],
      ['<redacted>', 'secret'],
      ['<redacted>', 'secret'],
    ])
    // API_KEY= 的名稱留在文字裡
    expect(segs.map((s) => s.value).join('')).toContain('API_KEY=<redacted>')
  })
  test('路徑中間的 ~ 與 a~b 不算家目錄', () => {
    expect(splitRedactions('a~/b x~y').every((s) => s.type === 'text')).toBe(true)
  })
  test('行內程式碼裡不再切去識別化的值；沒閉合的反引號照字面', () => {
    expect(tokenize('`<email>`')).toEqual([{ type: 'code', value: '<email>' }])
    expect(tokenize('一個 ` 反引號')).toEqual([{ type: 'text', value: '一個 ` 反引號' }])
  })
  test('空字串沒有任何片段', () => {
    expect(tokenize('')).toEqual([])
  })
})

describe('highlight / countMatches', () => {
  test('不分大小寫、保留原字', () => {
    expect(highlight('Contrast 與 contrast', 'CONTRAST')).toEqual([
      { text: 'Contrast', hit: true },
      { text: ' 與 ', hit: false },
      { text: 'contrast', hit: true },
    ])
  })
  test('特殊字元照字面比對，不當成 regex', () => {
    expect(countMatches('a(b) a*b <img onerror=x> a.b', '(')).toBe(1)
    expect(countMatches('a(b) a*b', '*')).toBe(1)
    expect(countMatches('<img onerror=x>', '<')).toBe(1)
    expect(countMatches('a.b axb', '.')).toBe(1)
  })
  test('空白或空的 query 不標示', () => {
    expect(highlight('abc', '  ')).toEqual([{ text: 'abc', hit: false }])
    expect(highlight('', 'a')).toEqual([])
    expect(countMatches('abc', '')).toBe(0)
  })
  test('不重疊計數，500 個也正確', () => {
    expect(countMatches('aaaa', 'aa')).toBe(2)
    expect(countMatches('x '.repeat(500), 'x')).toBe(500)
  })
})

describe('parseBlocks', () => {
  test('段落、清單、小標與表格', () => {
    const b = parseBlocks('### 標題\n第一段\n接續\n\n- 一\n- 二\n| token | 淺色 |\n|---|---|\n| --bg | #fff |')
    expect(b).toEqual([
      { type: 'h', text: '標題' },
      { type: 'p', text: '第一段 接續' },
      { type: 'ul', items: ['一', '二'] },
      { type: 'table', head: ['token', '淺色'], rows: [['--bg', '#fff']] },
    ])
    expect(blocksText(b)).toContain('--bg')
  })
  test('空字串沒有區塊', () => {
    expect(parseBlocks('')).toEqual([])
  })
})

describe('charCount / truncate', () => {
  test('字數不算空白，中英文各算一個', () => {
    expect(charCount('ab 中文\n c')).toBe(5)
  })
  test('超過才截斷', () => {
    expect(truncate('一二三', 3)).toBe('一二三')
    expect(truncate('一二三四', 3)).toBe('一二三…')
  })
})
