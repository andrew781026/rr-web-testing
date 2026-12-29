<script setup lang="ts">
import { computed, ref } from 'vue'
import { findProduct, formatPrice } from '../data/products'
import { useCartStore } from '../stores/cart'

const props = defineProps<{ id: string }>()
const cart = useCartStore()
const product = computed(() => findProduct(props.id))
const qty = ref(1)
</script>

<template>
  <section v-if="product" class="detail">
    <span class="emoji big">{{ product.emoji }}</span>
    <div>
      <h1>{{ product.name }}</h1>
      <p class="price">{{ formatPrice(product.price) }}</p>
      <p>{{ product.description }}</p>
      <div class="row">
        <input v-model.number="qty" type="number" min="1" class="qty" aria-label="數量" data-sentry-id="detail-qty" />
        <button class="primary" data-sentry-id="add-to-cart" @click="cart.add(product.id, qty)">加入購物車</button>
      </div>
      <RouterLink to="/" data-sentry-id="back-to-products">← 回商品列表</RouterLink>
    </div>
  </section>
  <p v-else>找不到這個商品。<RouterLink to="/" data-sentry-id="back-to-products">回商品列表</RouterLink></p>
</template>
