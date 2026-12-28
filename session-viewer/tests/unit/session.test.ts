import { describe, expect, test } from 'vitest'
import { SAMPLE, SAMPLE_PREV } from '../../src/data/sample'
import { agentDuration, agentStatLabel, countTools, groupNames, groupTools, orphanAgents, parseSession, parseSessionText, sessionStats } from '../../src/lib/session'
import { axisTicks, buildTimeline, percentAt } from '../../src/lib/timeline'
import type { Item, Tool } from '../../src/types'

const minimal = (extra: object = {}) => ({ format: 'claude-session', version: 1, turns: [], agents: [], ...extra })

describe('parseSessionText', () => {
  test('空檔、壞 JSON、格式不對都回傳中文錯誤而不丟例外', () => {
    expect(parseSessionText('')).toEqual({ ok: false, error: '檔案是空的。' })
    expect(parseSessionText('{oops')).toMatchObject({ ok: false, error: expect.stringContaining('不是有效的 JSON') })
    expect(parseSessionText('[]')).toMatchObject({ ok: false, error: expect.stringContaining('最外層') })
    expect(parseSessionText('{"turns":[]}')).toMatchObject({ ok: false, error: expect.stringContaining('format') })
    expect(parseSessionText(JSON.stringify(minimal({ version: 2 })))).toMatchObject({ ok: false, error: expect.stringContaining('版本') })
    expect(parseSessionText(JSON.stringify({ format: 'claude-session', version: 1 }))).toMatchObject({ ok: false, error: expect.stringContaining('turns') })
    expect(parseSessionText(JSON.stringify(minimal({ start: 'noon' })))).toMatchObject({ ok: false, error: expect.stringContaining('start') })
  })
  test('0 個要求是合法的空紀錄', () => {
    const r = parseSessionText(JSON.stringify(minimal()))
    expect(r.ok && r.session.turns).toEqual([])
  })
  test('範例資料可以來回轉換', () => {
    const r = parseSessionText(JSON.stringify(SAMPLE))
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.warnings).toEqual([])
      expect(r.session.turns).toHaveLength(4)
      expect(r.session.agents).toHaveLength(4)
    }
  })
})

describe('parseSession 的容錯', () => {
  test('交辦的 agent 不在紀錄裡時給警告', () => {
    const r = parseSession(minimal({ turns: [{ n: 1, items: [{ kind: 'agent', agent: 9 }] }] }))
    expect(r.ok && r.warnings).toEqual(['第 1 個要求交辦的 agent #9 不在紀錄裡。'])
  })
  test('壞掉的要求、agent、項目略過並補上預設值', () => {
    const r = parseSession(
      minimal({
        turns: [null, { items: [{ kind: 'user', text: 42 }, 'junk', { nokind: true }, { kind: 'tools', tools: 'x' }] }],
        agents: [{ n: 1, thread: null, steps: [{ kind: 'text', text: null }, 5] }, 'junk'],
        branches: 'main',
      }),
    )
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.warnings).toHaveLength(2)
    const items = r.session.turns[0].items
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({ kind: 'user', text: '42' })
    expect(items[1]).toMatchObject({ kind: 'tools', tools: [] })
    expect(r.session.agents[0]).toMatchObject({ thread: [], title: 'Agent #1', role: 'general-purpose' })
    expect(r.session.agents[0].steps).toEqual([{ kind: 'text', text: '' }])
    expect(r.session.branches).toEqual([])
  })
})

describe('groupTools', () => {
  const tool = (name: string): Tool => ({ kind: 'tool', name, title: name })
  test('連續 3 個以上才合併，Write／Edit 不合併', () => {
    const items: Item[] = [tool('Read'), tool('Grep'), { kind: 'assistant', time: '', text: 'x' }, tool('Read'), tool('Grep'), tool('Bash'), tool('Edit'), tool('Read')]
    const g = groupTools(items)
    expect(g.map((i) => i.kind)).toEqual(['tool', 'tool', 'assistant', 'tools', 'tool', 'tool'])
    const group = g[3]
    expect(group.kind === 'tools' && groupNames(group)).toEqual(['Read', 'Grep', 'Bash'])
    expect(countTools(g)).toBe(7)
  })
})

describe('統計（範例資料）', () => {
  test('四個數字', () => {
    const st = sessionStats(SAMPLE)
    expect(st).toMatchObject({ turns: 4, agents: 4, running: 1, stopped: 1, failed: 0, duration: '1 小時 12 分' })
    // 主對話：第 1 個要求 3+1+1、第 2 個 3、第 4 個 1 = 9；agent：6+12+3+4 = 25
    expect(st.mainTools).toBe(9)
    expect(st.agentTools).toBe(25)
    expect(agentStatLabel(st)).toBe('Subagent · 1 執行中、1 已停止')
  })
  test('沒有時間時歷時顯示 —', () => {
    expect(sessionStats({ ...SAMPLE_PREV, start: '', end: '' }).duration).toBe('—')
  })
  test('agent 的時間文字', () => {
    expect(agentDuration(SAMPLE.agents[1])).toBe('10:05–10:29（24 分）')
    expect(agentDuration(SAMPLE.agents[2])).toBe('10:49 起')
  })
  test('沒有交辦位置的 agent', () => {
    expect(orphanAgents(SAMPLE)).toEqual([])
    expect(orphanAgents({ ...SAMPLE, turns: [] }).map((a) => a.n)).toEqual([1, 2, 3, 4])
  })
})

describe('timeline（與設計稿的位置一致）', () => {
  test('百分比與刻度', () => {
    expect(percentAt('10:31', '10:02', '11:14')).toBe(40.3)
    expect(percentAt('09:00', '10:02', '11:14')).toBe(100) // 跨午夜視為之後，夾在 100
    expect(percentAt('10:02', '10:02', '10:02')).toBe(0)
    expect(axisTicks('10:02', '11:14')).toEqual(['10:02', '10:20', '10:38', '10:56', '11:14'])
  })
  test('pin、泳道、分支', () => {
    const t = buildTimeline(SAMPLE)
    expect(t.pins.map((p) => p.left)).toEqual([0, 40.3, 63.9, 69.4])
    expect(t.lanes.find((l) => l.n === 1)).toMatchObject({ left: 2.8, width: 15.3, open: false })
    expect(t.lanes.find((l) => l.n === 3)).toMatchObject({ left: 65.3, width: 34.7, open: true })
    expect(t.lanes.find((l) => l.n === 4)).toMatchObject({ left: 66.7, width: 4.2, stopAt: 70.8 })
    expect(t.branches.map((b) => b.name)).toEqual(['feat/dark-toggle', 'fix/contrast'])
  })
})
