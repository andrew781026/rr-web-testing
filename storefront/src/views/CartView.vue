<script setup lang="ts">
import { formatPrice } from '../data/products'
import { useCartStore } from '../stores/cart'

const cart = useCartStore()

function onQtyChange(id: string, event: Event) {
  const input = event.target as HTMLInputElement
  // 空白當成不合法（不是 0），保留原本的數量
  cart.setQty(id, input.value.trim() === '' ? NaN : Number(input.value))
  // 不合法的值被忽略時，輸入框換回購物車裡的數量（該列被移除時就不必管）
  const line = cart.lines.find((l) => l.product.id === id)
  if (line) input.value = String(line.qty)
}
</script>

<template>
  <h1>購物車</h1>
  <p v-if="!cart.lines.length">購物車是空的。<RouterLink to="/" data-sentry-id="back-to-products">去逛逛</RouterLink></p>
  <template v-else>
    <table class="cart">
      <thead>
        <tr>
          <th scope="col">商品</th>
          <th scope="col">數量</th>
          <th scope="col" class="num">小計</th>
          <th scope="col"><span class="visually-hidden">操作</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="l in cart.lines" :key="l.product.id" :data-product="l.product.id">
          <td>{{ l.product.emoji }} {{ l.product.name }}</td>
          <td>
            <input
              type="number"
              min="0"
              class="qty"
              :aria-label="`${l.product.name} 的數量`"
              :value="l.qty"
              data-sentry-id="cart-qty"
              @change="onQtyChange(l.product.id, $event)"
            />
          </td>
          <td class="price num">{{ formatPrice(l.qty * l.product.price) }}</td>
          <td><button data-sentry-id="cart-remove" @click="cart.remove(l.product.id)">移除</button></td>
        </tr>
      </tbody>
    </table>
    <p class="total">合計：{{ formatPrice(cart.total) }}</p>
    <RouterLink to="/checkout" class="button primary" data-sentry-id="go-checkout">前往結帳</RouterLink>
  </template>
</template>
