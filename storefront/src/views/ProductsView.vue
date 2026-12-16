<script setup lang="ts">
import { formatPrice, PRODUCTS } from '../data/products'
import { useCartStore } from '../stores/cart'

const cart = useCartStore()
</script>

<template>
  <h1>所有商品</h1>
  <ul class="grid">
    <li v-for="p in PRODUCTS" :key="p.id" class="card" :data-product="p.id">
      <RouterLink :to="`/products/${p.id}`" class="card-body" :data-sentry-id="`product-${p.id}`">
        <span class="emoji">{{ p.emoji }}</span>
        <span class="name">{{ p.name }}</span>
        <span class="price">{{ formatPrice(p.price) }}</span>
      </RouterLink>
      <button class="primary" data-sentry-id="add-to-cart" @click="cart.add(p.id)">加入購物車</button>
    </li>
  </ul>
</template>
