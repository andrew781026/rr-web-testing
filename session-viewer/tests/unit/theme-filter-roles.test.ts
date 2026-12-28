import { describe, expect, test } from 'vitest'
import { countSystem, isVisible } from '../../src/lib/filter'
import { roleClass, roleLabel, statusClass, statusLabel } from '../../src/lib/roles'
import { loadTheme, nextTheme, saveTheme, THEME_KEY } from '../../src/lib/theme'
import type { Item } from '../../src/types'

describe('theme', () => {
  test('自動 → 淺色 → 深色 → 自動', () => {
    expect(nextTheme('auto')).toBe('light')
    expect(nextTheme('light')).toBe('dark')
    expect(nextTheme('dark')).toBe('auto')
  })
  test('讀寫 storage；值不對時回到自動', () => {
    const map = new Map<string, string>()
    const st = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) }
    saveTheme(st, 'dark')
    expect(map.get(THEME_KEY)).toBe('dark')
    expect(loadTheme(st)).toBe('dark')
    map.set(THEME_KEY, 'purple')
    expect(loadTheme(st)).toBe('auto')
  })
  test('storage 丟錯或不存在時仍可用', () => {
    const bad = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('QuotaExceeded')
      },
    }
    expect(loadTheme(bad)).toBe('auto')
    expect(() => saveTheme(bad, 'light')).not.toThrow()
    expect(loadTheme(undefined)).toBe('auto')
  })
})

describe('filter', () => {
  const items: Item[] = [
    { kind: 'user', time: '10:00', text: 'u' },
    { kind: 'assistant', time: '10:00', text: 'a' },
    { kind: 'tool', name: 'Bash', title: 't' },
    { kind: 'agent', agent: 1 },
    { kind: 'notify', time: '10:00', text: 'n' },
    { kind: 'marker', icon: 'send', agent: 1 },
    { kind: 'marker', icon: 'interrupt', prefix: 'x' },
    { kind: 'system', text: 's' },
    { kind: 'missing-agent', description: 'd' },
  ]
  const kinds = (mode: 'all' | 'conversation' | 'agents', showTools = true, showSystem = false) =>
    items.filter((i) => isVisible(i, { mode, showTools, showSystem })).map((i) => (i.kind === 'marker' ? `marker-${i.icon}` : i.kind))
  test('全部（系統標記預設隱藏）', () => {
    expect(kinds('all')).toEqual(['user', 'assistant', 'tool', 'agent', 'notify', 'marker-send', 'marker-interrupt', 'missing-agent'])
  })
  test('只看對話', () => {
    expect(kinds('conversation')).toEqual(['user', 'assistant', 'tool', 'marker-interrupt'])
  })
  test('只看 agent', () => {
    expect(kinds('agents')).toEqual(['agent', 'notify', 'marker-send', 'missing-agent'])
  })
  test('隱藏工具呼叫、顯示系統標記', () => {
    expect(kinds('all', false, true)).toEqual(['user', 'assistant', 'agent', 'notify', 'marker-send', 'marker-interrupt', 'system', 'missing-agent'])
    expect(countSystem(items)).toBe(1)
  })
})

describe('roles', () => {
  test('六種角色各有樣式，未知角色用 general-purpose 的樣式', () => {
    expect(['pg', 'qa', 'designer', 'pm', 'researcher', 'general-purpose'].map(roleClass)).toEqual(['r-pg', 'r-qa', 'r-des', 'r-pm', 'r-res', 'r-gen'])
    expect(roleClass('Explore')).toBe('r-gen')
    expect(roleLabel('Explore')).toBe('其他一般任務')
  })
  test('五種狀態', () => {
    expect(['done', 'failed', 'running', 'stopped', 'interrupted'].map(statusLabel)).toEqual(['完成', '失敗', '執行中', '已停止', '已中斷'])
    expect(statusClass('interrupted')).toBe('stop')
    expect(statusClass('weird')).toBe('done')
  })
})
