import { mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sentryMock } from '../sentry-mock'

vi.mock('../../src/sentry', () => sentryMock)

const { default: CheckoutView } = await import('../../src/views/CheckoutView.vue')
const { useCartStore } = await import('../../src/stores/cart')

/** 掛載結帳頁；元件丟出的錯誤由 errorHandler 接住（正式環境由 Sentry 的 Vue errorHandler 接） */
function mountCheckout() {
  const errors: unknown[] = []
  const w = mount(CheckoutView, {
    global: {
      stubs: { RouterLink: RouterLinkStub },
      config: { errorHandler: (err) => void errors.push(err) },
    },
  })
  return { w, errors }
}

describe('CheckoutView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    const cart = useCartStore()
    cart.add('mug', 2)
    cart.add('lamp')
  })

  it('一開始沒有付款失敗提示；危險按鈕保留 data-sentry-id 與 .danger', () => {
    const { w } = mountCheckout()
    expect(w.find('[role="alert"]').exists()).toBe(false)
    const btn = w.find('[data-sentry-id="simulate-payment-failure"]')
    expect(btn.classes()).toContain('danger')
    expect(btn.attributes('type')).toBe('button')
  })

  it('模擬付款失敗：在表單上方顯示提示、保留購物車，錯誤仍會丟出', async () => {
    const { w, errors } = mountCheckout()
    await w.find('[data-sentry-id="simulate-payment-failure"]').trigger('click')

    expect(errors).toHaveLength(1)
    expect((errors[0] as Error).message).toBe('付款失敗：金流回應 402（3 件，NT$ 2,050）')
    expect(sentryMock.record).toHaveBeenLastCalledWith(
      expect.objectContaining({ category: 'checkout.submit', level: 'warning', data: { items: 3, total: 2050 } }),
    )

    const alert = w.find('[role="alert"]')
    expect(alert.exists()).toBe(true)
    expect(alert.find('strong').text()).toBe('付款失敗')
    expect(alert.text()).toContain('購物車內容已保留')
    // 提示在表單前面，表單（含合計）不變
    expect(alert.element.nextElementSibling).toBe(w.find('form.checkout').element)
    expect(w.find('form.checkout').text()).toContain('合計 NT$ 2,050')
    expect(useCartStore().count).toBe(3)
  })

  it('付款失敗後送出訂單成功：提示消失、購物車清空並送出訂單訊息', async () => {
    const { w } = mountCheckout()
    await w.find('[data-sentry-id="simulate-payment-failure"]').trigger('click')
    expect(w.find('[role="alert"]').exists()).toBe(true)

    await w.find('form.checkout').trigger('submit')
    expect(w.find('[role="alert"]').exists()).toBe(false)
    expect(w.text()).toMatch(/感謝您的訂購！訂單編號 ORD-\w+/)
    expect(useCartStore().count).toBe(0)
    expect(sentryMock.Sentry.captureMessage).toHaveBeenCalledWith(expect.stringMatching(/^訂單成立 ORD-\w+（3 件，NT\$ 2,050）$/))
    expect(sentryMock.record).toHaveBeenCalledWith(expect.objectContaining({ category: 'checkout.submit', message: '送出訂單' }))
  })
})
