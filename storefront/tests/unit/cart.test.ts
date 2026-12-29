import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sentryMock } from '../sentry-mock'

vi.mock('../../src/sentry', () => sentryMock)

const { isValidQty, useCartStore } = await import('../../src/stores/cart')
const { useToastStore } = await import('../../src/stores/toast')

describe('cart store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('加入、修改數量、移除時更新件數與合計，並記錄 cart.* breadcrumbs', () => {
    const cart = useCartStore()
    cart.add('mug')
    cart.add('mug')
    cart.add('lamp')
    expect(cart.count).toBe(3)
    expect(cart.total).toBe(2050)
    cart.setQty('mug', 5)
    expect(cart.total).toBe(5 * 380 + 1290)
    cart.remove('lamp')
    expect(cart.lines.map((l) => l.product.id)).toEqual(['mug'])
    expect(sentryMock.record.mock.calls.map(([c]) => c.category)).toEqual([
      'cart.add',
      'cart.add',
      'cart.add',
      'cart.update',
      'cart.remove',
    ])
    expect(sentryMock.record).toHaveBeenNthCalledWith(2, expect.objectContaining({ data: { productId: 'mug', qty: 2 } }))
  })

  it('數量改成 0 以下等於移除', () => {
    const cart = useCartStore()
    cart.add('tee', 2)
    cart.setQty('tee', 0)
    expect(cart.lines).toHaveLength(0)
    expect(sentryMock.record).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'cart.remove' }))
  })

  it('加入購物車時顯示提示（商品名稱與這次加入的數量）', () => {
    const cart = useCartStore()
    const toast = useToastStore()
    cart.add('headphones', 2)
    expect(toast.message).toBe('已加入購物車：無線耳機 ×2')
    cart.add('mug')
    expect(toast.message).toBe('已加入購物車：陶瓷馬克杯 ×1')
  })

  it('不存在的商品不會出現在購物車，也不顯示提示', () => {
    const cart = useCartStore()
    const toast = useToastStore()
    cart.add('no-such-item')
    expect(cart.lines).toHaveLength(0)
    expect(cart.count).toBe(0)
    expect(toast.message).toBeNull()
  })

  it('clear() 清空購物車', () => {
    const cart = useCartStore()
    cart.add('bag', 3)
    cart.clear()
    expect(cart.count).toBe(0)
    expect(cart.total).toBe(0)
  })

  it.each([
    ['0', 0],
    ['負數', -2],
    ['NaN', NaN],
    ['空白（v-model.number 清空時的空字串）', '' as unknown as number],
    ['小數', 1.5],
    ['Infinity', Infinity],
  ])('add() 遇到不合法的數量（%s）時購物車不變、不記 breadcrumb、不顯示提示', (_label, qty) => {
    const cart = useCartStore()
    const toast = useToastStore()
    cart.add('lamp', qty)
    expect(cart.lines).toHaveLength(0)
    expect(cart.count).toBe(0)
    expect(sentryMock.record).not.toHaveBeenCalled()
    expect(toast.message).toBeNull()
  })

  it('add() 遇到不合法的數量時，已在購物車的數量不變', () => {
    const cart = useCartStore()
    cart.add('lamp', 2)
    cart.add('lamp', -2)
    cart.add('lamp', 0)
    expect(cart.lines).toEqual([expect.objectContaining({ qty: 2 })])
    expect(sentryMock.record).toHaveBeenCalledTimes(1)
  })

  it('setQty() 負數等於移除；NaN、小數、Infinity 不做任何改變', () => {
    const cart = useCartStore()
    cart.add('mug', 3)
    cart.add('lamp', 1)
    vi.clearAllMocks()
    for (const bad of [NaN, 1.5, Infinity]) cart.setQty('mug', bad)
    expect(cart.lines.find((l) => l.product.id === 'mug')?.qty).toBe(3)
    expect(sentryMock.record).not.toHaveBeenCalled()
    cart.setQty('lamp', -2)
    expect(cart.lines.map((l) => l.product.id)).toEqual(['mug'])
    expect(sentryMock.record).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'cart.remove' }))
  })

  it('isValidQty() 只接受正整數', () => {
    expect([1, 2, 99].every(isValidQty)).toBe(true)
    expect([0, -1, 1.5, NaN, Infinity, '', '2', null, undefined].some(isValidQty)).toBe(false)
  })
})
