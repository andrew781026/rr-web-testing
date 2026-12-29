import { mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sentryMock } from '../sentry-mock'

vi.mock('../../src/sentry', () => sentryMock)

const { default: App } = await import('../../src/App.vue')
const { default: ProductsView } = await import('../../src/views/ProductsView.vue')
const { TOAST_DURATION } = await import('../../src/stores/toast')

describe('App 的加入購物車提示', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('按「加入購物車」後徽章加一並出現提示，3 秒後消失；live region 一直存在', async () => {
    // RouterView 換成商品列表，模擬在首頁操作
    const w = mount(App, { global: { stubs: { RouterLink: RouterLinkStub, RouterView: ProductsView } } })
    const region = w.find('[role="status"]')
    expect(region.exists()).toBe(true)
    expect(region.attributes('aria-live')).toBe('polite')
    expect(w.find('[data-testid="toast"]').exists()).toBe(false)

    await w.find('[data-product="lamp"] [data-sentry-id="add-to-cart"]').trigger('click')
    expect(w.find('.cart-link .badge').text()).toBe('1')
    expect(w.find('[data-testid="toast"]').text()).toBe('已加入購物車：LED 檯燈 ×1')

    vi.advanceTimersByTime(TOAST_DURATION)
    await w.vm.$nextTick()
    expect(w.find('[data-testid="toast"]').exists()).toBe(false)
    expect(w.find('[role="status"]').exists()).toBe(true)
  })
})
