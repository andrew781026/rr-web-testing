// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, test } from 'vitest'
import { nextTick } from 'vue'
import AgentCard from '../../src/components/AgentCard.vue'
import AgentDrawer from '../../src/components/AgentDrawer.vue'
import { SAMPLE, SAMPLE_PREV } from '../../src/data/sample'
import { view } from '../../src/state'

const agent = (n: number) => SAMPLE.agents.find((a) => a.n === n)!
afterEach(() => {
  view.query = ''
})

describe('AgentCard', () => {
  test('完成：標題、角色、時間、prompt 預設收合、SendMessage 與回報', async () => {
    const w = mount(AgentCard, { props: { agent: agent(2) } })
    expect(w.attributes('id')).toBe('agent-2')
    expect(w.get('.kicker').text()).toContain('交辦 subagent #2')
    expect(w.get('.card-title').text()).toBe('實作深色模式切換')
    expect(w.get('.card-meta').text()).toContain('10:05–10:29（24 分）')
    expect(w.get('.card-meta').text()).toContain('12 個工具呼叫')
    const fold = w.get('button.fold')
    expect(fold.attributes('aria-expanded')).toBe('false')
    expect(w.find('.prompt').exists()).toBe(false)
    await fold.trigger('click')
    expect(w.get('.prompt').text()).toContain('localStorage')
    const thread = w.findAll('[data-thread]')
    expect(thread.map((t) => t.attributes('data-thread'))).toEqual(['message', 'report'])
    expect(thread[0].text()).toContain('主 agent 追加訊息（SendMessage）')
    expect(thread[1].text()).toContain('回報（SubagentHandback）')
    expect(w.get('[data-open-drawer]').text()).toBe(`開啟完整過程（${agent(2).steps.length} 筆）`)
  })
  test('回報裡的表格', () => {
    const w = mount(AgentCard, { props: { agent: agent(1) } })
    expect(w.findAll('table.mini tbody tr')).toHaveLength(2)
  })
  test('執行中：尚未回報', () => {
    const w = mount(AgentCard, { props: { agent: agent(3) } })
    expect(w.classes()).toContain('card-running')
    expect(w.get('.waiting').text()).toContain('尚未回報')
    expect(w.get('.waiting').text()).toContain('匯出時這個 agent 仍在執行')
    expect(w.get('.card-meta').text()).toContain('10:49 起')
  })
  test('已停止：使用者要求停止', () => {
    const w = mount(AgentCard, { props: { agent: agent(4) } })
    expect(w.classes()).toContain('card-stopped')
    expect(w.get('.card-head .st').text()).toBe('已停止')
    expect(w.get('[data-thread="stopped"]').text()).toContain('使用者要求停止')
  })
  test('失敗：回報（未完成）', () => {
    const w = mount(AgentCard, { props: { agent: SAMPLE_PREV.agents[0] } })
    expect(w.classes()).toContain('card-failed')
    expect(w.get('[data-thread="report"]').text()).toContain('回報（未完成）')
  })
  test('搜尋到 prompt 時自動展開', async () => {
    const w = mount(AgentCard, { props: { agent: agent(2) } })
    view.query = 'localStorage'
    await nextTick()
    await nextTick()
    expect(w.get('button.fold').attributes('aria-expanded')).toBe('true')
  })
  test('按「開啟完整過程」送出 open 事件', async () => {
    const w = mount(AgentCard, { props: { agent: agent(2) } })
    await w.get('[data-open-drawer]').trigger('click')
    expect(w.emitted('open')?.[0]?.[0]).toBe(2)
  })
})

describe('AgentDrawer', () => {
  test('dialog、標題、prompt 與各步驟；關閉與回到卡片', async () => {
    const w = mount(AgentDrawer, { props: { agent: agent(2) }, attachTo: document.body })
    const dlg = w.get('[role="dialog"]')
    expect(dlg.attributes('aria-modal')).toBe('true')
    expect(w.get('#drawer-title').text()).toBe('#2 實作深色模式切換 · 完整過程')
    expect(w.findAll('[data-step]').map((s) => s.attributes('data-step'))).toEqual(['text', 'message', 'report'])
    expect(w.text()).toContain('交辦的 prompt')
    await nextTick()
    expect(document.activeElement?.textContent).toContain('關閉')
    await w.get('[data-scrim]').trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
    await w.findAll('.dbar button')[0].trigger('click')
    expect(w.emitted('back')).toHaveLength(1)
    w.unmount()
  })
})
