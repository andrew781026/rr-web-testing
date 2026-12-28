// docs/sessions/session-json.mjs（export-session.mjs 寫 session.json 用）產生的資料，檢視器要能直接開啟。
// 用合成的 JSONL 記錄驗證轉換結果，確保匯出與檢視器的格式同步。
import { describe, expect, test } from 'vitest'
// @ts-expect-error -- 純 JS 模組，沒有型別宣告
import { buildSessionJson, deepMap, truncate } from '../../../docs/sessions/session-json.mjs'
import { parseSession, sessionStats } from '../../src/lib/session'

const T = (hm: string) => new Date(`2026-12-20T${hm}:00`).toISOString()
const user = (hm: string, content: unknown, extra: object = {}) => ({ type: 'user', timestamp: T(hm), gitBranch: 'main', version: '2.4.1', message: { role: 'user', content }, ...extra })
const asst = (hm: string, content: unknown[], extra: object = {}) => ({ type: 'assistant', timestamp: T(hm), gitBranch: 'main', message: { role: 'assistant', content }, ...extra })
const toolUse = (id: string, name: string, input: object) => ({ type: 'tool_use', id, name, input })
const result = (hm: string, id: string, content: unknown, extra: object = {}) => user(hm, [{ type: 'tool_result', tool_use_id: id, content, ...extra }], { gitBranch: undefined })

const records = [
  user('10:02', '請 designer 出 token，pg 實作'),
  asst('10:03', [{ type: 'text', text: '好的。' }, { type: 'thinking', thinking: '不該出現' }]),
  asst('10:03', [toolUse('t1', 'Read', { file_path: 'src/a.ts' })]),
  result('10:03', 't1', 'l1\nl2\nl3'),
  asst('10:04', [toolUse('t2', 'Agent', { description: '整理 token', subagent_type: 'designer', prompt: '請整理', run_in_background: true })]),
  { ...result('10:04', 't2', 'Async agent launched'), toolUseResult: { isAsync: true, agentId: 'agentaaa1111' } },
  asst('10:05', [toolUse('t3', 'Agent', { description: '實作切換', subagent_type: 'pg', prompt: '請實作', model: 'sonnet', run_in_background: true })]),
  { ...result('10:05', 't3', 'Async agent launched'), toolUseResult: { isAsync: true, agentId: 'agentbbb2222' } },
  asst('10:06', [toolUse('t4', 'Agent', { description: '不見了', prompt: 'x' })]),
  result('10:06', 't4', 'done'),
  user('10:15', '<task-notification><summary>Agent「整理 token」完成</summary><status>completed</status></task-notification>', { origin: { kind: 'task-notification' } }),
  user('10:15', 'report', { origin: { kind: 'peer', from: 'agentaaa1111', handback: true, handbackReportText: '### token 好了\n- 12 個' } }),
  asst('10:16', [toolUse('t5', 'SendMessage', { to: 'agentbbb2222', summary: 'token 已完成', message: '請沿用 token' })]),
  result('10:16', 't5', 'sent'),
  asst('10:17', [toolUse('t6', 'Bash', { command: 'npm test', description: '跑測試' })]),
  result('10:18', 't6', 'x'.repeat(2500), { is_error: true }),
  user('10:20', '停掉 pg，然後 push', { gitBranch: 'fix/contrast' }),
  asst('10:21', [toolUse('t7', 'TaskStop', { task_id: 'agentbbb2222' })], { gitBranch: 'fix/contrast' }),
  result('10:21', 't7', 'stopped'),
  asst('10:22', [toolUse('t8', 'Edit', { file_path: 'src/b.ts', old_string: 'a', new_string: 'b\nc' })], { gitBranch: 'fix/contrast' }),
  result('10:22', 't8', 'ok'),
  user('10:23', [{ type: 'text', text: '[Request interrupted by user]' }], { gitBranch: 'fix/contrast' }),
  user('10:24', '<command-name>/clear</command-name>', { gitBranch: 'fix/contrast' }),
  user('10:24', 'skill 內容', { isMeta: true, gitBranch: 'fix/contrast' }),
]

const agents = [
  {
    id: 'agentaaa1111',
    num: 1,
    meta: { toolUseId: 't2', description: '整理 token', agentType: 'designer' },
    records: [
      user('10:04', '請整理'),
      asst('10:05', [{ type: 'text', text: '先讀檔' }, toolUse('a1', 'Read', { file_path: 'tokens.css' })]),
      result('10:05', 'a1', 'x'),
      asst('10:15', [toolUse('a2', 'SubagentHandback', { message: '### token 好了\n- 12 個' })]),
    ],
  },
  {
    id: 'agentbbb2222',
    num: 2,
    meta: { toolUseId: 't3', description: '實作切換', agentType: 'pg' },
    records: [
      user('10:05', '請實作'),
      user('10:16', 'The coordinator sent a message while you were working:\n請沿用 token', { origin: { kind: 'coordinator' } }),
      asst('10:17', [toolUse('b1', 'Write', { file_path: 'T.vue', content: '1\n2\n3' })]),
      result('10:17', 'b1', 'written'),
    ],
  },
  { id: 'orphan99', num: 3, meta: { description: '孤兒', agentType: 'Explore', finished: false }, records: [user('10:30', '查一下')] },
]

const json = buildSessionJson({ sessionId: '3f9c2a71-aaaa', records, agents, title: '測試', prev: { id: '8a41d0e2', title: '前一段' }, now: new Date('2026-12-20T11:00:00') })

describe('buildSessionJson', () => {
  test('檢視器可以直接開啟，沒有警告', () => {
    const r = parseSession(JSON.parse(JSON.stringify(json)))
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.warnings).toEqual([])
  })
  test('標頭欄位', () => {
    expect(json).toMatchObject({
      format: 'claude-session',
      version: 1,
      id: '3f9c2a71',
      title: '測試',
      date: '2026-12-20',
      start: '10:02',
      end: '10:24',
      exportedAt: '2026-12-20 11:00',
      claudeCodeVersion: '2.4.1',
      prev: { id: '8a41d0e2', title: '前一段' },
    })
    expect(json.branches).toEqual([
      { name: 'main', from: '10:02' },
      { name: 'fix/contrast', from: '10:20' },
    ])
  })
  test('使用者要求只算真正的使用者訊息（不含回報、通知、指令、meta）', () => {
    expect(json.turns.map((t: { request: string }) => t.request)).toEqual(['請 designer 出 token，pg 實作', '停掉 pg，然後 push'])
  })
  test('交辦位置、找不到紀錄的 agent、SendMessage 與回報出現在正確位置', () => {
    const kinds = json.turns[0].items.map((i: { kind: string; icon?: string }) => (i.icon ? `${i.kind}-${i.icon}` : i.kind))
    expect(kinds).toEqual(['user', 'assistant', 'tool', 'agent', 'agent', 'missing-agent', 'notify', 'marker-done', 'marker-send', 'tool'])
    expect(json.turns[0].items[3]).toEqual({ kind: 'agent', agent: 1 })
    expect(json.turns[0].items[5]).toMatchObject({ description: '不見了' })
    expect(json.agents[0].thread).toEqual([{ kind: 'report', time: '10:15', text: '### token 好了\n- 12 個' }])
    expect(json.agents[1].thread[0]).toMatchObject({ kind: 'message', quote: 'token 已完成', text: '請沿用 token' })
  })
  test('agent 的狀態、步驟與工具呼叫數', () => {
    const [a1, a2, a3] = json.agents
    expect(a1).toMatchObject({ n: 1, role: 'designer', status: 'done', background: true, start: '10:04', end: '10:15', toolCount: 1, prompt: '請整理' })
    expect(a1.steps.map((s: { kind: string }) => s.kind)).toEqual(['text', 'tool', 'report'])
    expect(a2).toMatchObject({ status: 'stopped', model: 'sonnet', toolCount: 1 })
    expect(a2.steps.map((s: { kind: string }) => s.kind)).toEqual(['message', 'tool'])
    expect(a2.steps[1]).toMatchObject({ name: 'Write', newFileLines: 3 })
    expect(a2.thread.at(-1)).toMatchObject({ kind: 'stopped' })
    expect(a3).toMatchObject({ status: 'running', role: 'Explore' })
    expect(a3.end).toBeUndefined()
  })
  test('第 2 個要求：停止、Edit 差異、中斷與 /clear', () => {
    const t2 = json.turns[1]
    expect(t2.status).toBe('interrupted')
    const kinds = t2.items.map((i: { kind: string; icon?: string }) => (i.icon ? `${i.kind}-${i.icon}` : i.kind))
    expect(kinds).toEqual(['user', 'marker-stop', 'tool', 'marker-interrupt', 'marker-clear'])
    expect(t2.items[2]).toMatchObject({ name: 'Edit', diff: '- a\n+ b\n+ c' })
    expect(t2.items[4]).toMatchObject({ command: '/clear' })
  })
  test('超過 2000 字元的結果截斷並保留提示', () => {
    const bash = json.turns[0].items[9]
    expect(bash).toMatchObject({ name: 'Bash', title: '跑測試', command: 'npm test', error: true })
    expect(bash.output).toMatch(/…（已截斷，原長 2500 字元）$/)
    expect(truncate('abc', 5)).toBe('abc')
  })
  test('統計：2 個要求、3 個 agent、工具呼叫 主對話 3（Read、Bash、Edit）＋ agent 2', () => {
    const r = parseSession(json)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(sessionStats(r.session)).toMatchObject({ turns: 2, agents: 3, running: 1, stopped: 1, mainTools: 3, agentTools: 2 })
  })
  test('thinking 不輸出', () => {
    expect(JSON.stringify(json)).not.toContain('不該出現')
  })
  test('沒有任何使用者要求時 turns 是空陣列', () => {
    const empty = buildSessionJson({ sessionId: 'abcdef12', records: [], agents: [] })
    expect(empty.turns).toEqual([])
    expect(parseSession(empty).ok).toBe(true)
  })
  test('deepMap 對每個字串套用去識別化', () => {
    expect(deepMap({ a: ['me@example.com', 1, { b: 'me@example.com' }] }, (s: string) => s.replace(/\S+@\S+/, '<email>'))).toEqual({ a: ['<email>', 1, { b: '<email>' }] })
  })
})
