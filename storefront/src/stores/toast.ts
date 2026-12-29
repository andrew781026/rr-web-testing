import { defineStore } from 'pinia'
import { ref } from 'vue'

/** 顯示多久後自動消失（毫秒） */
export const TOAST_DURATION = 3000

/** 頁面底部的短暫提示（例如「已加入購物車」）；同時只顯示一則，新的會取代舊的並重新計時。 */
export const useToastStore = defineStore('toast', () => {
  const message = ref<string | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined

  function show(text: string, duration = TOAST_DURATION) {
    message.value = text
    clearTimeout(timer)
    timer = setTimeout(() => (message.value = null), duration)
  }

  function dismiss() {
    clearTimeout(timer)
    message.value = null
  }

  return { message, show, dismiss }
})
