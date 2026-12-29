import { DOMWrapper, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sentryMock } from '../sentry-mock'

vi.mock('../../src/sentry', () => sentryMock)

const { default: ProductView } = await import('../../src/views/ProductView.vue')
const { useCartStore } = await import('../../src/stores/cart')
const { useToastStore } = await import('../../src/stores/toast')

const mountProduct = (id = 'lamp', options: { attachTo?: Element } = {}) =>
  mount(ProductView, { props: { id }, global: { stubs: { RouterLink: RouterLinkStub } }, ...options })

/** Types a value without leaving the field: only an input event (VTU's setValue also fires change). */
async function typeValue(input: DOMWrapper<Element>, value: string) {
  ;(input.element as HTMLInputElement).value = value
  await input.trigger('input')
}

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

  it.each(['0', '-2', '', '1.5'])('數量填「%s」後按加入購物車：不加入、不顯示加入提示，顯示錯誤提示並把焦點移回輸入框', async (value) => {
    const w = mountProduct(undefined, { attachTo: document.body })
    const input = w.find('input.qty')
    await typeValue(input, value)
    // typing alone doesn't mark the field
    expect(input.attributes('aria-invalid')).toBeUndefined()
    expect(w.find('#qty-error').exists()).toBe(false)
    const button = w.find('[data-sentry-id="add-to-cart"]')
    ;(button.element as HTMLButtonElement).focus()
    await button.trigger('click')
    expect(useCartStore().count).toBe(0)
    expect(useToastStore().message).toBeNull()
    expect(sentryMock.record).not.toHaveBeenCalled()
    const hint = w.find('#qty-error')
    expect(hint.text()).toBe('請輸入 1 以上的整數')
    expect(hint.classes()).toContain('field-error')
    expect(hint.find('svg[aria-hidden="true"]').exists()).toBe(true)
    expect(hint.element.parentElement?.getAttribute('aria-live')).toBe('polite')
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(input.attributes('aria-describedby')).toBe('qty-error')
    expect(document.activeElement).toBe(input.element)
    // the button stays enabled
    expect(button.attributes('disabled')).toBeUndefined()
    w.unmount()
  })

  it.each(['0', '-2', '', '1.5'])('數量填「%s」後離開輸入框（change）就顯示錯誤提示', async (value) => {
    const w = mountProduct()
    const input = w.find('input.qty')
    await input.setValue(value)
    await input.trigger('change')
    expect(w.find('#qty-error').text()).toBe('請輸入 1 以上的整數')
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(input.attributes('aria-describedby')).toBe('qty-error')
  })

  it('合法數量離開輸入框不顯示錯誤提示；aria-live 區域一開始就存在但是空的', async () => {
    const w = mountProduct()
    const region = w.find('[aria-live="polite"]')
    expect(region.exists()).toBe(true)
    expect(region.text()).toBe('')
    const input = w.find('input.qty')
    await input.setValue('4')
    await input.trigger('change')
    expect(w.find('#qty-error').exists()).toBe(false)
    expect(input.attributes('aria-invalid')).toBeUndefined()
    expect(input.attributes('aria-describedby')).toBeUndefined()
  })

  it('輸入過程不閃出提示：逐字輸入 1、空白、12 都不顯示', async () => {
    const w = mountProduct()
    const input = w.find('input.qty')
    for (const value of ['', '1', '', '-', '12']) {
      await typeValue(input, value)
      expect(w.find('#qty-error').exists(), `value "${value}"`).toBe(false)
      expect(input.attributes('aria-invalid')).toBeUndefined()
    }
  })

  it('顯示提示後改成正整數立刻隱藏，改成其他無效值則保持顯示', async () => {
    const w = mountProduct()
    const input = w.find('input.qty')
    await typeValue(input, '0')
    await w.find('[data-sentry-id="add-to-cart"]').trigger('click')
    expect(w.find('#qty-error').exists()).toBe(true)
    await typeValue(input, '-2')
    expect(w.find('#qty-error').exists()).toBe(true)
    expect(input.attributes('aria-invalid')).toBe('true')
    await typeValue(input, '2')
    expect(w.find('#qty-error').exists()).toBe(false)
    expect(input.attributes('aria-invalid')).toBeUndefined()
    expect(input.attributes('aria-describedby')).toBeUndefined()
    await w.find('[data-sentry-id="add-to-cart"]').trigger('click')
    expect(useCartStore().count).toBe(2)
    expect(useToastStore().message).toBe('已加入購物車：LED 檯燈 ×2')
  })

  it('找不到商品時顯示提示與返回連結', () => {
    const w = mountProduct('no-such-item')
    expect(w.text()).toContain('找不到這個商品。')
    expect(w.find('[data-sentry-id="back-to-products"]').exists()).toBe(true)
  })
})
