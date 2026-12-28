import { describe, expect, test } from 'vitest'
import { formatDuration, fromMinutes, minutesBetween, toMinutes } from '../../src/lib/time'

describe('time', () => {
  test('HH:MM 與分鐘互換', () => {
    expect(toMinutes('10:02')).toBe(602)
    expect(toMinutes('0:05')).toBe(5)
    expect(fromMinutes(602)).toBe('10:02')
    expect(fromMinutes(1440 + 61)).toBe('01:01')
  })
  test('格式錯誤丟出錯誤', () => {
    expect(() => toMinutes('10')).toThrow('時間格式錯誤')
    expect(() => toMinutes('24:00')).toThrow()
    expect(() => toMinutes('10:60')).toThrow()
  })
  test('跨午夜的間隔加一天', () => {
    expect(minutesBetween('10:02', '11:14')).toBe(72)
    expect(minutesBetween('23:50', '00:10')).toBe(20)
  })
  test('歷時的寫法', () => {
    expect(formatDuration(24)).toBe('24 分')
    expect(formatDuration(72)).toBe('1 小時 12 分')
    expect(formatDuration(120)).toBe('2 小時')
    expect(formatDuration(0)).toBe('0 分')
  })
})
