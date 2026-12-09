<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  COLS, ROWS, DELTAS, canMove, createInitialPieces, directionToCell, isSolved,
  type Direction, type Piece,
} from './game/board'
import { Sentry } from './sentry'

const pieces = ref<Piece[]>(createInitialPieces())
const selectedId = ref<string | null>(null)
const moves = ref(0)
const solved = ref(false)
const notice = ref('')

const selected = computed(() => pieces.value.find((p) => p.id === selectedId.value) ?? null)

/** 盤面上的空格，用來接收點擊移動。 */
const emptyCells = computed(() => {
  const cells: { x: number; y: number }[] = []
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const taken = pieces.value.some((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h)
      if (!taken) cells.push({ x, y })
    }
  }
  return cells
})

function snapshot() {
  return pieces.value.map((p) => `${p.name}@${p.x},${p.y}`).join(' ')
}

function select(piece: Piece) {
  if (solved.value) return
  selectedId.value = piece.id
  Sentry.addBreadcrumb({ category: 'game.select', message: `選取 ${piece.name}`, data: { piece: piece.id, x: piece.x, y: piece.y } })
}

function move(dir: Direction) {
  const piece = selected.value
  if (!piece || solved.value) return
  if (!canMove(pieces.value, piece, dir)) {
    Sentry.addBreadcrumb({ category: 'game.move', level: 'warning', message: `${piece.name} 無法往 ${dir} 移動`, data: { piece: piece.id, dir } })
    notice.value = `${piece.name} 無法往該方向移動`
    return
  }
  const from = { x: piece.x, y: piece.y }
  const [dx, dy] = DELTAS[dir]
  piece.x += dx
  piece.y += dy
  moves.value++
  notice.value = ''
  Sentry.addBreadcrumb({
    category: 'game.move',
    message: `${piece.name} 往 ${dir} 移動`,
    data: { piece: piece.id, dir, from, to: { x: piece.x, y: piece.y }, moves: moves.value },
  })

  if (isSolved(pieces.value)) {
    solved.value = true
    selectedId.value = null
    Sentry.captureMessage(`華容道過關（${moves.value} 步）`, 'info')
  }
}

function clickCell(x: number, y: number) {
  const dir = selected.value && directionToCell(selected.value, x, y)
  if (dir) move(dir)
}

function reset() {
  pieces.value = createInitialPieces()
  selectedId.value = null
  moves.value = 0
  solved.value = false
  notice.value = ''
  Sentry.addBreadcrumb({ category: 'game.reset', message: '重新開始' })
}

function reportState() {
  Sentry.captureMessage('華容道目前狀態回報', { level: 'info', extra: { moves: moves.value, board: snapshot() } })
  notice.value = '已送出狀態回報'
}

function throwTestError() {
  // 由 Sentry 的 Vue errorHandler 捕捉，連同 breadcrumbs 一起送出
  throw new Error(`華容道測試錯誤（第 ${moves.value} 步）`)
}

const KEY_DIRS: Record<string, Direction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }

function onKeydown(e: KeyboardEvent) {
  const dir = KEY_DIRS[e.key]
  if (!dir || !selected.value) return
  e.preventDefault()
  move(dir)
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <main class="game">
    <h1>華容道</h1>
    <p class="hint">點選棋子後，用方向鍵、下方按鈕，或點旁邊的空格移動。讓曹操從底部出口離開即過關。</p>

    <div class="status">
      <span>步數：{{ moves }}</span>
      <span v-if="solved" class="win">過關！</span>
      <span v-else-if="notice" class="notice">{{ notice }}</span>
    </div>

    <div class="board" :style="{ '--cols': COLS, '--rows': ROWS }">
      <div
        v-for="c in emptyCells"
        :key="`${c.x}-${c.y}`"
        class="cell"
        :data-sentry-id="`cell-${c.x}-${c.y}`"
        :style="{ gridColumn: c.x + 1, gridRow: c.y + 1 }"
        @click="clickCell(c.x, c.y)"
      />
      <button
        v-for="p in pieces"
        :key="p.id"
        type="button"
        :data-piece="p.id"
        :data-sentry-id="`piece-${p.id}`"
        :class="['piece', `piece--${p.w}x${p.h}`, { 'piece--selected': p.id === selectedId, 'piece--boss': p.id === 'caocao' }]"
        :style="{ gridColumn: `${p.x + 1} / span ${p.w}`, gridRow: `${p.y + 1} / span ${p.h}` }"
        @click="select(p)"
      >
        {{ p.name }}
      </button>
    </div>
    <div class="exit">出口</div>

    <div class="controls">
      <button type="button" data-sentry-id="move-up" :disabled="!selected" @click="move('up')">↑</button>
      <button type="button" data-sentry-id="move-left" :disabled="!selected" @click="move('left')">←</button>
      <button type="button" data-sentry-id="move-down" :disabled="!selected" @click="move('down')">↓</button>
      <button type="button" data-sentry-id="move-right" :disabled="!selected" @click="move('right')">→</button>
    </div>

    <div class="tools">
      <button type="button" data-sentry-id="reset" @click="reset">重新開始</button>
      <button type="button" data-sentry-id="report-state" @click="reportState">回報目前狀態</button>
      <button type="button" class="danger" data-sentry-id="throw-test-error" @click="throwTestError">送出測試錯誤</button>
    </div>
  </main>
</template>
