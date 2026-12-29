<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { findProduct, formatPrice } from '../data/products'
import { isValidQty, useCartStore } from '../stores/cart'

const props = defineProps<{ id: string }>()
const cart = useCartStore()
const product = computed(() => findProduct(props.id))
const qty = ref<number | ''>(1)
const qtyInvalid = computed(() => !isValidQty(qty.value))
const qtyInput = useTemplateRef<HTMLInputElement>('qtyInput')

// The hint (and aria-invalid) only shows after leaving the input or pressing 加入購物車 with an
// invalid quantity, so it doesn't flash while typing; it hides as soon as the value is valid again.
const showQtyError = ref(false)
watch(qty, (value) => {
  if (isValidQty(value)) showQtyError.value = false
})

function onQtyChange() {
  showQtyError.value = qtyInvalid.value
}

function addToCart(id: string) {
  if (qtyInvalid.value) {
    showQtyError.value = true
    qtyInput.value?.focus()
    return
  }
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
      <div class="qty-field">
        <div class="row">
          <input
            ref="qtyInput"
            v-model.number="qty"
            type="number"
            min="1"
            step="1"
            class="qty"
            aria-label="數量"
            :aria-invalid="showQtyError || undefined"
            :aria-describedby="showQtyError ? 'qty-error' : undefined"
            data-sentry-id="detail-qty"
            @change="onQtyChange"
          />
          <button class="primary" data-sentry-id="add-to-cart" @click="addToCart(product.id)">加入購物車</button>
        </div>
        <div aria-live="polite">
          <p v-if="showQtyError" id="qty-error" class="field-error">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
              <circle cx="8" cy="8" r="6.5" />
              <path d="M8 4.6v4" />
              <path d="M8 11.2v.2" />
            </svg>
            請輸入 1 以上的整數
          </p>
        </div>
      </div>
      <RouterLink to="/" data-sentry-id="back-to-products">← 回商品列表</RouterLink>
    </div>
  </section>
  <p v-else>找不到這個商品。<RouterLink to="/" data-sentry-id="back-to-products">回商品列表</RouterLink></p>
</template>
