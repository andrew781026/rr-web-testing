<script setup lang="ts">
import { ref } from 'vue'
import { formatPrice } from '../data/products'
import { record, Sentry } from '../sentry'
import { useCartStore } from '../stores/cart'

const cart = useCartStore()
const name = ref('')
const email = ref('')
const done = ref<string | null>(null)

function submit() {
  record({ category: 'checkout.submit', message: '送出訂單', data: { items: cart.count, total: cart.total } })
  const orderId = `ORD-${Date.now().toString(36).toUpperCase()}`
  Sentry.captureMessage(`訂單成立 ${orderId}（${cart.count} 件，${formatPrice(cart.total)}）`)
  cart.clear()
  done.value = orderId
}

function simulatePaymentFailure() {
  record({ category: 'checkout.submit', message: '送出訂單（模擬付款失敗）', level: 'warning', data: { items: cart.count, total: cart.total } })
  throw new Error(`付款失敗：金流回應 402（${cart.count} 件，${formatPrice(cart.total)}）`)
}
</script>

<template>
  <h1>結帳</h1>
  <p v-if="done">感謝您的訂購！訂單編號 <strong>{{ done }}</strong>。<RouterLink to="/" data-sentry-id="back-to-products">繼續購物</RouterLink></p>
  <p v-else-if="!cart.lines.length">購物車是空的。<RouterLink to="/" data-sentry-id="back-to-products">去逛逛</RouterLink></p>
  <form v-else class="checkout" @submit.prevent="submit">
    <p>共 {{ cart.count }} 件，合計 <strong>{{ formatPrice(cart.total) }}</strong></p>
    <label>姓名 <input v-model="name" required data-sentry-id="checkout-name" /></label>
    <label>Email <input v-model="email" type="email" required data-sentry-id="checkout-email" /></label>
    <div class="row">
      <button type="submit" class="primary" data-sentry-id="checkout-submit">送出訂單</button>
      <button type="button" class="danger" data-sentry-id="simulate-payment-failure" @click="simulatePaymentFailure">
        模擬付款失敗
      </button>
    </div>
  </form>
</template>
