<script setup lang="ts">
import { computed, ref } from 'vue'
import { findProduct, formatPrice } from '../data/products'
import { isValidQty, useCartStore } from '../stores/cart'

const props = defineProps<{ id: string }>()
const cart = useCartStore()
const product = computed(() => findProduct(props.id))
const qty = ref<number | ''>(1)
const qtyInvalid = computed(() => !isValidQty(qty.value))

function addToCart(id: string) {
  if (qtyInvalid.value) return
  cart.add(id, qty.value as number)
}
</script>

<template>
  <section v-if="product" class="detail">
    <span class="emoji big">{{ product.emoji }}</span>
    <div>
      <h1>{{ product.name }}</h1>
      <p class="price">{{ formatPrice(product.price) }}</p>
      <p>{{ product.description }}</p>
      <div class="row">
        <input
          v-model.number="qty"
          type="number"
          min="1"
          step="1"
          class="qty"
          aria-label="數量"
          :aria-invalid="qtyInvalid || undefined"
          data-sentry-id="detail-qty"
        />
        <button class="primary" data-sentry-id="add-to-cart" @click="addToCart(product.id)">加入購物車</button>
      </div>
      <RouterLink to="/" data-sentry-id="back-to-products">← 回商品列表</RouterLink>
    </div>
  </section>
  <p v-else>找不到這個商品。<RouterLink to="/" data-sentry-id="back-to-products">回商品列表</RouterLink></p>
</template>
