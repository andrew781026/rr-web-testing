import { mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sentryMock } from '../sentry-mock'

vi.mock('../../src/sentry', () => sentryMock)

const { default: ProductView } = await import('../../src/views/ProductView.vue')
const { useCartStore } = await import('../../src/stores/cart')
const { useToastStore } = await import('../../src/stores/toast')

const mountProduct = (id = 'lamp') =>
  mount(ProductView, { props: { id }, global: { stubs: { RouterLink: RouterLinkStub } } })

describe('ProductView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('顯示商品資訊，保留數量與加入購物車的 data-sentry-id', () => {
    const w = mountProduct()
    expect(w.find('h1').text()).toBe('LED 檯燈')
    const input = w.find('input.qty')
    expect(input.attributes('data-sentry-id')).toBe('detail-qty')
    expect(input.attributes('aria-label')).toBe('數量')
    expect(input.attributes('aria-invalid')).toBeUndefined()
    expect(w.find('[data-sentry-id="add-to-cart"]').text()).toBe('加入購物車')
  })

  it('填正整數後加入購物車，顯示提示', async () => {
    const w = mountProduct()
    await w.find('input.qty').setValue('3')
    await w.find('[data-sentry-id="add-to-cart"]').trigger('click')
    expect(useCartStore().count).toBe(3)
    expect(useToastStore().message).toBe('已加入購物車：LED 檯燈 ×3')
  })

  it.each(['0', '-2', '', '1.5'])('數量填「%s」時不加入購物車、不顯示提示，輸入框標成 aria-invalid', async (value) => {
    const w = mountProduct()
    const input = w.find('input.qty')
    await input.setValue(value)
    expect(input.attributes('aria-invalid')).toBe('true')
    await w.find('[data-sentry-id="add-to-cart"]').trigger('click')
    expect(useCartStore().count).toBe(0)
    expect(useToastStore().message).toBeNull()
    expect(sentryMock.record).not.toHaveBeenCalled()
  })

  it('改回合法的數量後可以再加入', async () => {
    const w = mountProduct()
    const input = w.find('input.qty')
    await input.setValue('-2')
    await w.find('[data-sentry-id="add-to-cart"]').trigger('click')
    await input.setValue('2')
    expect(input.attributes('aria-invalid')).toBeUndefined()
    await w.find('[data-sentry-id="add-to-cart"]').trigger('click')
    expect(useCartStore().count).toBe(2)
  })

  it('找不到商品時顯示提示與返回連結', () => {
    const w = mountProduct('no-such-item')
    expect(w.text()).toContain('找不到這個商品。')
    expect(w.find('[data-sentry-id="back-to-products"]').exists()).toBe(true)
  })
})
