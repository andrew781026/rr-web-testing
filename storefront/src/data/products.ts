export interface Product {
  id: string
  name: string
  price: number
  emoji: string
  description: string
}

export const PRODUCTS: Product[] = [
  { id: 'mug', name: '陶瓷馬克杯', price: 380, emoji: '☕', description: '350ml，可微波，手工上釉。' },
  { id: 'tee', name: '有機棉 T 恤', price: 590, emoji: '👕', description: '100% 有機棉，中性版型。' },
  { id: 'bag', name: '帆布托特包', price: 450, emoji: '👜', description: '厚磅帆布，可放 15 吋筆電。' },
  { id: 'notebook', name: '點陣筆記本', price: 220, emoji: '📓', description: 'A5，160 頁，平攤裝訂。' },
  { id: 'plant', name: '桌上型多肉', price: 320, emoji: '🪴', description: '附陶盆，好照顧。' },
  { id: 'headphones', name: '無線耳機', price: 2490, emoji: '🎧', description: '藍牙 5.3，續航 30 小時。' },
  { id: 'lamp', name: 'LED 檯燈', price: 1290, emoji: '💡', description: '三段色溫，USB-C 供電。' },
  { id: 'socks', name: '羊毛襪（兩雙）', price: 350, emoji: '🧦', description: '美麗諾羊毛，保暖透氣。' },
]

export function findProduct(id: string) {
  return PRODUCTS.find((p) => p.id === id)
}

export function formatPrice(n: number) {
  return `NT$ ${n.toLocaleString('zh-TW')}`
}
