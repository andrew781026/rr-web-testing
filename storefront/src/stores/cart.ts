import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { findProduct, type Product } from '../data/products'
import { record } from '../sentry'
import { useToastStore } from './toast'

export interface CartLine {
  product: Product
  qty: number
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
    quantities.value[id] = (quantities.value[id] ?? 0) + qty
    record({ category: 'cart.add', message: `加入購物車：${id}`, data: { productId: id, qty: quantities.value[id] } })
    // 加入後除了徽章數字，也給一個看得到（並會被報讀）的提示
    const product = findProduct(id)
    if (product) toast.show(`已加入購物車：${product.name} ×${qty}`)
  }

  function setQty(id: string, qty: number) {
    if (qty <= 0) return remove(id)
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
