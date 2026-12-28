import { describe, expect, test } from 'vitest'
import { diffStats, parseDiff, summarizeOutput } from '../../src/lib/output'

const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n')

describe('summarizeOutput', () => {
  test('剛好 20 行不收合，21 行收合', () => {
    expect(summarizeOutput(lines(20)).collapsed).toBe(false)
    const o = summarizeOutput(lines(21))
    expect(o.collapsed).toBe(true)
    expect(o.lineCount).toBe(21)
    expect(o.lastLine).toBe('line 21')
  })
  test('結尾的空行不算行數，最後一行取最後一個非空行', () => {
    const o = summarizeOutput('a\nb\n\n')
    expect(o.lineCount).toBe(2)
    expect(o.lastLine).toBe('b')
  })
  test('錯誤結果收合時先顯示前 14 行', () => {
    const o = summarizeOutput(lines(86), true)
    expect(o.preview.split('\n')).toHaveLength(14)
    expect(o.preview.endsWith('line 14')).toBe(true)
  })
  test('沒有收合的錯誤結果整段顯示', () => {
    expect(summarizeOutput(lines(5), true).preview).toBe(lines(5))
  })
  test('空結果是 0 行', () => {
    const o = summarizeOutput('')
    expect(o.lineCount).toBe(0)
    expect(o.collapsed).toBe(false)
  })
  test('辨識匯出時的截斷提示並去掉它', () => {
    const o = summarizeOutput('abc\n…（已截斷，原長 5321 字元）')
    expect(o.truncatedFrom).toBe(5321)
    expect(o.text).toBe('abc')
  })
  test('一萬行也很快', () => {
    const t = Date.now()
    const o = summarizeOutput(lines(10_000), true)
    expect(o.lineCount).toBe(10_000)
    expect(Date.now() - t).toBeLessThan(200)
  })
})

describe('diff', () => {
  test('+／- 開頭的行上色並計數', () => {
    expect(parseDiff('- a\n+ b\n+ c\n d').map((l) => l.type)).toEqual(['del', 'add', 'add', 'ctx'])
    expect(diffStats('- a\n+ b\n+ c')).toEqual({ add: 2, del: 1 })
  })
})
