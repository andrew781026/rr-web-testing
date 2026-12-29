<script setup lang="ts">
import { useCartStore } from './stores/cart'
import { useToastStore } from './stores/toast'

const cart = useCartStore()
const toast = useToastStore()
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
  <!-- live region 一直存在，報讀軟體才會念出新出現的提示 -->
  <div class="toast-region" role="status" aria-live="polite">
    <p v-if="toast.message" class="toast" data-testid="toast">{{ toast.message }}</p>
  </div>
</template>
