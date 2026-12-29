import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { findProduct, type Product } from '../data/products'
import { record } from '../sentry'
import { useToastStore } from './toast'

export interface CartLine {
  product: Product
  qty: number
}

/** 數量是否為正整數（v-model.number 清空時會給空字串，也要擋掉）。 */
export function isValidQty(qty: unknown): qty is number {
  return typeof qty === 'number' && Number.isInteger(qty) && qty > 0
}

export const useCartStore = defineStore('cart', () => {
  const toast = useToastStore()
  const quantities = ref<Record<string, number>>({})

  const lines = computed<CartLine[]>(() =>
    Object.entries(quantities.value).flatMap(([id, qty]) => {
      const product = findProduct(id)
      return product ? [{ product, qty }] : []
    }),
  )
  const count = computed(() => lines.value.reduce((sum, l) => sum + l.qty, 0))
  const total = computed(() => lines.value.reduce((sum, l) => sum + l.qty * l.product.price, 0))

  function add(id: string, qty = 1) {
    // 0、負數、空白、小數都不加入：購物車不變，也不記 breadcrumb、不顯示提示
    if (!isValidQty(qty)) return
    quantities.value[id] = (quantities.value[id] ?? 0) + qty
    record({ category: 'cart.add', message: `加入購物車：${id}`, data: { productId: id, qty: quantities.value[id] } })
    // 加入後除了徽章數字，也給一個看得到（並會被報讀）的提示
    const product = findProduct(id)
    if (product) toast.show(`已加入購物車：${product.name} ×${qty}`)
  }

  /** 改數量：0 以下等於移除；空白（NaN）與小數不合法，不做任何改變。 */
  function setQty(id: string, qty: number) {
    if (typeof qty !== 'number' || !Number.isFinite(qty)) return
    if (qty <= 0) return remove(id)
    if (!Number.isInteger(qty)) return
    quantities.value[id] = qty
    record({ category: 'cart.update', message: `修改數量：${id}`, data: { productId: id, qty } })
  }

  function remove(id: string) {
    delete quantities.value[id]
    record({ category: 'cart.remove', message: `移出購物車：${id}`, data: { productId: id } })
  }

  function clear() {
    quantities.value = {}
  }

  return { lines, count, total, add, setQty, remove, clear }
})
