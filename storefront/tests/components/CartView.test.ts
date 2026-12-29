import { mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sentryMock } from '../sentry-mock'

vi.mock('../../src/sentry', () => sentryMock)

const { default: CartView } = await import('../../src/views/CartView.vue')
const { useCartStore } = await import('../../src/stores/cart')

const mountCart = () => mount(CartView, { global: { stubs: { RouterLink: RouterLinkStub } } })

describe('CartView', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('空購物車只顯示提示，沒有表格', () => {
    const w = mountCart()
    expect(w.text()).toContain('購物車是空的。')
    expect(w.find('table').exists()).toBe(false)
  })

  it('表格有「商品、數量、小計」表頭，最後一欄只給報讀軟體', () => {
    useCartStore().add('mug')
    const w = mountCart()
    const ths = w.findAll('thead th')
    expect(ths.map((th) => th.text())).toEqual(['商品', '數量', '小計', '操作'])
    expect(ths.every((th) => th.attributes('scope') === 'col')).toBe(true)
    expect(ths[3].find('.visually-hidden').exists()).toBe(true)
  })

  it('每列的數量輸入框以商品名稱標示，保留 data-product 與 data-sentry-id', () => {
    const cart = useCartStore()
    cart.add('mug', 2)
    cart.add('lamp')
    const w = mountCart()
    const rows = w.findAll('tbody tr')
    expect(rows.map((r) => r.attributes('data-product'))).toEqual(['mug', 'lamp'])
    const mugQty = rows[0].find('input.qty')
    expect(mugQty.attributes('aria-label')).toBe('陶瓷馬克杯 的數量')
    expect(mugQty.attributes('data-sentry-id')).toBe('cart-qty')
    expect(rows[1].find('input.qty').attributes('aria-label')).toBe('LED 檯燈 的數量')
    expect(w.find('.total').text()).toBe('合計：NT$ 2,050')
  })

  it('修改數量與移除會更新小計與合計', async () => {
    const cart = useCartStore()
    cart.add('mug', 2)
    cart.add('lamp')
    const w = mountCart()
    const qty = w.find('tr[data-product="mug"] input.qty')
    await qty.setValue('5')
    await qty.trigger('change')
    expect(w.find('tr[data-product="mug"] td.price').text()).toBe('NT$ 1,900')
    expect(w.find('.total').text()).toBe('合計：NT$ 3,190')
    await w.find('tr[data-product="lamp"] [data-sentry-id="cart-remove"]').trigger('click')
    expect(w.find('tr[data-product="lamp"]').exists()).toBe(false)
    expect(w.find('.total').text()).toBe('合計：NT$ 1,900')
  })

  it('數量清空或填小數時保留原本的數量，輸入框換回原值', async () => {
    const cart = useCartStore()
    cart.add('mug', 2)
    const w = mountCart()
    const qty = w.find('tr[data-product="mug"] input.qty')
    for (const bad of ['', '1.5']) {
      await qty.setValue(bad)
      await qty.trigger('change')
      expect((qty.element as HTMLInputElement).value).toBe('2')
      expect(cart.lines[0].qty).toBe(2)
    }
    expect(w.find('.total').text()).toBe('合計：NT$ 760')
  })

  it('數量改成 0 或負數會移除該列', async () => {
    const cart = useCartStore()
    cart.add('mug', 2)
    cart.add('lamp')
    const w = mountCart()
    const mug = w.find('tr[data-product="mug"] input.qty')
    await mug.setValue('-2')
    await mug.trigger('change')
    expect(w.find('tr[data-product="mug"]').exists()).toBe(false)
    const lamp = w.find('tr[data-product="lamp"] input.qty')
    await lamp.setValue('0')
    await lamp.trigger('change')
    expect(w.find('table').exists()).toBe(false)
    expect(w.text()).toContain('購物車是空的。')
  })
})
