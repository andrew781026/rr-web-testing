<script setup lang="ts">
import { ref } from 'vue'
import { formatPrice } from '../data/products'
import { record, Sentry } from '../sentry'
import { useCartStore } from '../stores/cart'

const cart = useCartStore()
const name = ref('')
const email = ref('')
const done = ref<string | null>(null)
/** 付款失敗時顯示在表單上方的提示；購物車不清空，讓使用者可以再試一次 */
const paymentError = ref<string | null>(null)

function submit() {
  record({ category: 'checkout.submit', message: '送出訂單', data: { items: cart.count, total: cart.total } })
  const orderId = `ORD-${Date.now().toString(36).toUpperCase()}`
  Sentry.captureMessage(`訂單成立 ${orderId}（${cart.count} 件，${formatPrice(cart.total)}）`)
  cart.clear()
  paymentError.value = null
  done.value = orderId
}

function simulatePaymentFailure() {
  record({ category: 'checkout.submit', message: '送出訂單（模擬付款失敗）', level: 'warning', data: { items: cart.count, total: cart.total } })
  // 先設定提示再丟出錯誤：畫面顯示回饋，錯誤仍由 Sentry 的 Vue errorHandler 捕捉送到 mock-sentry
  paymentError.value = '金流回應 402，請稍後再試或改用其他付款方式。購物車內容已保留。'
  throw new Error(`付款失敗：金流回應 402（${cart.count} 件，${formatPrice(cart.total)}）`)
}
</script>

<template>
  <h1>結帳</h1>
  <p v-if="done">感謝您的訂購！訂單編號 <strong>{{ done }}</strong>。<RouterLink to="/" data-sentry-id="back-to-products">繼續購物</RouterLink></p>
  <p v-else-if="!cart.lines.length">購物車是空的。<RouterLink to="/" data-sentry-id="back-to-products">去逛逛</RouterLink></p>
  <template v-else>
    <div v-if="paymentError" class="alert" role="alert" data-testid="payment-error">
      <strong>付款失敗</strong>
      <span class="alert-detail">{{ paymentError }}</span>
    </div>
    <form class="checkout" @submit.prevent="submit">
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
</template>
