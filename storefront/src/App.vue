<script setup lang="ts">
import { useCartStore } from './stores/cart'

const cart = useCartStore()
</script>

<template>
  <header class="topbar">
    <RouterLink to="/" class="brand" data-sentry-id="nav-home">🛍️ Storefront</RouterLink>
    <RouterLink to="/cart" class="cart-link" data-sentry-id="nav-cart">
      購物車 <span class="badge">{{ cart.count }}</span>
    </RouterLink>
  </header>
  <main class="container">
    <RouterView />
  </main>
</template>
