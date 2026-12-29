import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TOAST_DURATION, useToastStore } from '../../src/stores/toast'

describe('toast store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('一開始沒有提示，show() 後顯示，預設 3 秒後自動消失', () => {
    const toast = useToastStore()
    expect(toast.message).toBeNull()
    toast.show('已加入購物車：陶瓷馬克杯 ×1')
    expect(toast.message).toBe('已加入購物車：陶瓷馬克杯 ×1')
    vi.advanceTimersByTime(TOAST_DURATION - 1)
    expect(toast.message).toBe('已加入購物車：陶瓷馬克杯 ×1')
    vi.advanceTimersByTime(1)
    expect(toast.message).toBeNull()
  })

  it('新的提示取代舊的並重新計時', () => {
    const toast = useToastStore()
    toast.show('第一則')
    vi.advanceTimersByTime(2000)
    toast.show('第二則')
    vi.advanceTimersByTime(2000) // 第一則的計時器若還在，這時會把訊息清掉
    expect(toast.message).toBe('第二則')
    vi.advanceTimersByTime(1000)
    expect(toast.message).toBeNull()
  })

  it('可自訂時間，dismiss() 立即關閉且不留下計時器', () => {
    const toast = useToastStore()
    toast.show('短提示', 500)
    vi.advanceTimersByTime(500)
    expect(toast.message).toBeNull()
    toast.show('手動關閉')
    toast.dismiss()
    expect(toast.message).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })
})
