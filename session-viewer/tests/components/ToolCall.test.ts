// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, test } from 'vitest'
import { nextTick } from 'vue'
import ToolCall from '../../src/components/ToolCall.vue'
import ToolGroupView from '../../src/components/ToolGroupView.vue'
import { setAllExpanded, view } from '../../src/state'
import type { Tool } from '../../src/types'

const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n')
afterEach(() => {
  view.query = ''
})

describe('ToolCall', () => {
  test('摘要列：名稱、標題、行數；點擊切換 aria-expanded', async () => {
    const w = mount(ToolCall, { props: { tool: { kind: 'tool', name: 'Bash', title: '列出檔案', command: 'ls', output: 'a\nb' } } })
    const btn = w.get('button.tsum')
    expect(btn.text()).toContain('Bash')
    expect(btn.text()).toContain('列出檔案')
    expect(w.get('.tmeta').text()).toBe('2 行')
    expect(btn.attributes('aria-expanded')).toBe('false')
    expect(w.find('.tbody').exists()).toBe(false)
    await btn.trigger('click')
    expect(btn.attributes('aria-expanded')).toBe('true')
    expect(w.get('.tbody').text()).toContain('指令')
    expect(w.findAll('pre').map((p) => p.text())).toEqual(['ls', 'a\nb'])
  })
  test('Write 顯示新檔行數，Edit 顯示 +N −N 並上色', async () => {
    const write = mount(ToolCall, { props: { tool: { kind: 'tool', name: 'Write', title: 'a.vue', newFileLines: 42 } } })
    expect(write.get('.tmeta').text()).toBe('新檔 · 42 行')
    const edit = mount(ToolCall, { props: { tool: { kind: 'tool', name: 'Edit', title: 'b.vue', diff: '- a\n+ b\n+ c' }, initialOpen: true } })
    expect(edit.get('.diff').text()).toBe('+2 −1')
    expect(edit.findAll('pre .al')).toHaveLength(2)
    expect(edit.findAll('pre .dl')).toHaveLength(1)
  })
  test('沒有結果：錯誤徽章與「無結果」', async () => {
    const w = mount(ToolCall, { props: { tool: { kind: 'tool', name: 'Bash', title: '推送', command: 'git push', error: true }, initialOpen: true } })
    expect(w.get('.terr').text()).toBe('錯誤')
    expect(w.get('.tmeta').text()).toBe('無結果')
    expect(w.text()).toContain('沒有結果紀錄')
  })
  test('剛好 20 行直接顯示；21 行收合並顯示最後一行，可展開', async () => {
    const t20 = mount(ToolCall, { props: { tool: { kind: 'tool', name: 'Bash', title: 'x', output: lines(20) }, initialOpen: true } })
    expect(t20.find('.collapsed').exists()).toBe(false)
    const t21 = mount(ToolCall, { props: { tool: { kind: 'tool', name: 'Bash', title: 'x', output: lines(21) }, initialOpen: true } })
    expect(t21.get('.collapsed').text()).toContain('21 行輸出，超過 20 行預設收合 · 最後一行：line 21')
    await t21.get('.collapsed button').trigger('click')
    expect(t21.find('.collapsed').exists()).toBe(false)
    expect(t21.get('pre').text()).toContain('line 1\n')
  })
  test('錯誤結果收合：紅條、前 14 行加漸層、「顯示全部 N 行」', async () => {
    const tool: Tool = { kind: 'tool', name: 'Bash', title: 'e2e', output: lines(86), error: true }
    const w = mount(ToolCall, { props: { tool, initialOpen: true } })
    expect(w.text()).toContain('結果（錯誤）· 86 行，超過 20 行預設收合；錯誤輸出先顯示前 14 行')
    const code = w.get('.code.err.clamp')
    expect(code.get('pre').text().split('\n')).toHaveLength(14)
    await w.get('button.more').trigger('click')
    expect(w.find('.clamp').exists()).toBe(false)
    expect(w.get('.code.err pre').text().split('\n')).toHaveLength(86)
  })
  test('匯出時截斷的結果顯示提示', () => {
    const w = mount(ToolCall, { props: { tool: { kind: 'tool', name: 'Read', title: 'a', output: 'abc\n…（已截斷，原長 3000 字元）' }, initialOpen: true } })
    expect(w.get('[data-truncated]').text()).toContain('原長 3000 字元')
    expect(w.get('pre').text()).toBe('abc')
  })
  test('搜尋到收合內容時自動展開；只在錯誤預覽裡時維持收合', async () => {
    const w = mount(ToolCall, { props: { tool: { kind: 'tool', name: 'Bash', title: 'x', output: lines(40) } } })
    view.query = 'line 35'
    await nextTick()
    await nextTick()
    expect(w.get('button.tsum').attributes('aria-expanded')).toBe('true')
    expect(w.find('.collapsed').exists()).toBe(false)
    expect(w.findAll('mark[data-hit]').map((m) => m.text())).toEqual(['line 35'])

    view.query = ''
    const e = mount(ToolCall, { props: { tool: { kind: 'tool', name: 'Bash', title: 'x', output: lines(40), error: true } } })
    view.query = 'line 3'
    await nextTick()
    await nextTick()
    // line 3 與 line 30–39 都符合，後者不在前 14 行裡 → 展開全部
    expect(e.find('.clamp').exists()).toBe(false)
  })
  test('全部展開／收合', async () => {
    const w = mount(ToolCall, { props: { tool: { kind: 'tool', name: 'Bash', title: 'x', command: 'ls' } } })
    setAllExpanded(true)
    await nextTick()
    expect(w.get('button.tsum').attributes('aria-expanded')).toBe('true')
    setAllExpanded(false)
    await nextTick()
    expect(w.get('button.tsum').attributes('aria-expanded')).toBe('false')
  })
})

describe('ToolGroupView', () => {
  test('「N 個工具呼叫」、名稱、錯誤數，展開後列出每個', async () => {
    const w = mount(ToolGroupView, {
      props: {
        group: {
          kind: 'tools',
          tools: [
            { kind: 'tool', name: 'Read', title: 'a' },
            { kind: 'tool', name: 'Grep', title: 'b' },
            { kind: 'tool', name: 'Read', title: 'c', error: true },
          ],
        },
      },
    })
    const btn = w.get('button.tsum')
    expect(w.get('.tname').text()).toBe('3 個工具呼叫')
    expect(w.get('.ttitle').text()).toBe('Read、Grep')
    expect(w.get('.terr').text()).toBe('1 個錯誤')
    await btn.trigger('click')
    expect(btn.attributes('aria-expanded')).toBe('true')
    expect(w.findAll('[data-tool]')).toHaveLength(3)
  })
})

describe('全部展開之後才出現的工具呼叫', () => {
  afterEach(() => setAllExpanded(false))
  const group = {
    kind: 'tools' as const,
    tools: [
      { kind: 'tool' as const, name: 'Glob', title: 'a', output: 'x' },
      { kind: 'tool' as const, name: 'Grep', title: 'b', output: 'y' },
      { kind: 'tool' as const, name: 'Read', title: 'c', output: 'z' },
    ],
  }
  test('群組在「全部展開」時展開，裡面的每個工具呼叫也展開', async () => {
    const w = mount(ToolGroupView, { props: { group } })
    setAllExpanded(true)
    await nextTick()
    await nextTick()
    const btns = w.findAll('button.tsum')
    expect(btns).toHaveLength(4)
    expect(btns.map((b) => b.attributes('aria-expanded'))).toEqual(['true', 'true', 'true', 'true'])
  })
  test('「全部展開」後才 mount 的群組與工具呼叫（例如後來開啟的抽屜）一開始就是展開的', () => {
    setAllExpanded(true)
    const g = mount(ToolGroupView, { props: { group } })
    expect(g.findAll('button.tsum').map((b) => b.attributes('aria-expanded'))).toEqual(['true', 'true', 'true', 'true'])
  })
  test('「全部收合」後再手動展開群組，裡面維持收合', async () => {
    const w = mount(ToolGroupView, { props: { group } })
    setAllExpanded(true)
    await nextTick()
    setAllExpanded(false)
    await nextTick()
    expect(w.findAll('button.tsum')).toHaveLength(1)
    await w.get('button.tsum').trigger('click')
    expect(w.findAll('button.tsum').slice(1).map((b) => b.attributes('aria-expanded'))).toEqual(['false', 'false', 'false'])
  })
})

describe('ToolGroupView 搜尋', () => {
  const group = {
    kind: 'tools' as const,
    tools: [
      { kind: 'tool' as const, name: 'Glob', title: 'pattern', output: 'alpha' },
      { kind: 'tool' as const, name: 'Grep', title: 'needle-title', output: 'beta' },
      { kind: 'tool' as const, name: 'Read', title: 'file', output: 'needle-body' },
    ],
  }
  const expanded = (w: ReturnType<typeof mount>) => w.findAll('button.tsum').map((b) => b.attributes('aria-expanded'))

  test('群組裡的結果符合時，群組與那個工具呼叫自動展開，其他維持收合', async () => {
    const w = mount(ToolGroupView, { props: { group } })
    expect(expanded(w)).toEqual(['false'])
    view.query = 'needle-body'
    await nextTick()
    await nextTick()
    expect(expanded(w)).toEqual(['true', 'false', 'false', 'true'])
    expect(w.findAll('mark[data-hit]').map((m) => m.text())).toEqual(['needle-body'])
  })
  test('只有工具標題符合時展開群組，但工具呼叫本身不展開（標題在摘要列上看得到）', async () => {
    const w = mount(ToolGroupView, { props: { group } })
    view.query = 'needle-title'
    await nextTick()
    await nextTick()
    expect(expanded(w)).toEqual(['true', 'false', 'false', 'false'])
  })
  test('沒有符合時群組維持收合', async () => {
    const w = mount(ToolGroupView, { props: { group } })
    view.query = 'zzz-no-match'
    await nextTick()
    expect(expanded(w)).toEqual(['false'])
  })
})
