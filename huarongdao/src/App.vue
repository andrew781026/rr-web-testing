<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  COLS, ROWS, DELTAS, canMove, createInitialPieces, directionToCell, isSolved,
  type Direction, type Piece,
} from './game/board'
import { Sentry, record } from './sentry'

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
  record({ category: 'game.select', message: `選取 ${piece.name}`, data: { piece: piece.id, x: piece.x, y: piece.y } })
}

function move(dir: Direction) {
  const piece = selected.value
  if (!piece || solved.value) return
  if (!canMove(pieces.value, piece, dir)) {
    record({ category: 'game.move', level: 'warning', message: `${piece.name} 無法往 ${dir} 移動`, data: { piece: piece.id, dir } })
    notice.value = `${piece.name} 無法往該方向移動`
    return
  }
  const from = { x: piece.x, y: piece.y }
  const [dx, dy] = DELTAS[dir]
  piece.x += dx
  piece.y += dy
  moves.value++
  notice.value = ''
  record({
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

function reset(message = '重新開始') {
  pieces.value = createInitialPieces()
  selectedId.value = null
  moves.value = 0
  solved.value = false
  notice.value = ''
  record({ category: 'game.reset', message })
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

/** 過關後棋子會停用，把焦點移到「再玩一次」，鍵盤使用者不會失去焦點。 */
const playAgainButton = ref<HTMLButtonElement | null>(null)
watch(solved, async (value) => {
  if (!value) return
  await nextTick()
  playAgainButton.value?.focus()
})

/**
 * 棋子與空格合成一個清單，依盤面閱讀順序（左上角先列後欄）排列，
 * 讓 Tab 順序和畫面位置一致；位置仍由 grid-column／grid-row 決定。
 */
type BoardItem =
  | { kind: 'piece'; key: string; x: number; y: number; piece: Piece }
  | { kind: 'cell'; key: string; x: number; y: number }

const boardItems = computed<BoardItem[]>(() => {
  const items: BoardItem[] = [
    ...pieces.value.map((p) => ({ kind: 'piece' as const, key: p.id, x: p.x, y: p.y, piece: p })),
    ...emptyCells.value.map((c) => ({ kind: 'cell' as const, key: `cell-${c.x}-${c.y}`, x: c.x, y: c.y })),
  ]
  return items.sort((a, b) => a.y - b.y || a.x - b.x)
})

/**
 * 移動後空格按鈕會被移除、棋子也可能在 DOM 裡換位置，焦點會掉到 body。
 * 移動前焦點在盤面上（或已經不在任何元素上）時，移動後把焦點交給移動的棋子；
 * 焦點在方向按鈕上時保持不動。過關由上面的 watch 改把焦點交給「再玩一次」。
 */
const board = ref<HTMLElement | null>(null)
watch(moves, async (value, old) => {
  if (value <= old || solved.value) return
  const active = document.activeElement
  const onBoard = !active || active === document.body || !!board.value?.contains(active)
  const id = selectedId.value
  if (!onBoard || !id) return
  await nextTick()
  board.value?.querySelector<HTMLElement>(`[data-piece="${id}"]`)?.focus()
}, { flush: 'pre' })
</script>

<template>
  <main class="game">
    <h1>華容道</h1>
    <p class="hint">點選棋子後，用方向鍵、下方按鈕，或點旁邊的空格移動。把曹操移到底部的出口即過關。</p>

    <div class="status" role="status" aria-live="polite">
      <span>步數：{{ moves }}</span>
      <span v-if="solved" class="win">過關！</span>
      <span v-else-if="notice" class="notice">{{ notice }}</span>
    </div>

    <section v-if="solved" class="banner" aria-labelledby="banner-title">
      <h2 id="banner-title" class="banner__title">恭喜破關</h2>
      <p class="banner__text">共 {{ moves }} 步，曹操已抵達出口。</p>
      <button ref="playAgainButton" type="button" class="banner__action" data-sentry-id="play-again" @click="reset('再玩一次')">再玩一次</button>
    </section>

    <div ref="board" :class="['board', { 'board--solved': solved }]" :style="{ '--cols': COLS, '--rows': ROWS }">
      <template v-for="item in boardItems" :key="item.key">
        <button
          v-if="item.kind === 'piece'"
          type="button"
          :data-piece="item.piece.id"
          :data-sentry-id="`piece-${item.piece.id}`"
          :aria-pressed="item.piece.id === selectedId"
          :disabled="solved"
          :class="['piece', `piece--${item.piece.w}x${item.piece.h}`, { 'piece--selected': item.piece.id === selectedId, 'piece--boss': item.piece.id === 'caocao' }]"
          :style="{ gridColumn: `${item.piece.x + 1} / span ${item.piece.w}`, gridRow: `${item.piece.y + 1} / span ${item.piece.h}` }"
          @click="select(item.piece)"
        >
          {{ item.piece.name }}
        </button>
        <button
          v-else
          type="button"
          class="cell"
          :data-sentry-id="`cell-${item.x}-${item.y}`"
          :aria-label="`空格（第 ${item.x + 1} 欄、第 ${item.y + 1} 列）`"
          :disabled="solved"
          :style="{ gridColumn: item.x + 1, gridRow: item.y + 1 }"
          @click="clickCell(item.x, item.y)"
        />
      </template>
    </div>
    <div class="exit">出口</div>

    <div class="controls">
      <button type="button" data-sentry-id="move-up" :disabled="!selected" @click="move('up')">↑</button>
      <button type="button" data-sentry-id="move-left" :disabled="!selected" @click="move('left')">←</button>
      <button type="button" data-sentry-id="move-down" :disabled="!selected" @click="move('down')">↓</button>
      <button type="button" data-sentry-id="move-right" :disabled="!selected" @click="move('right')">→</button>
    </div>

    <div class="tools">
      <button type="button" data-sentry-id="reset" @click="reset()">重新開始</button>
      <button type="button" data-sentry-id="report-state" @click="reportState">回報目前狀態</button>
      <button type="button" class="danger" data-sentry-id="throw-test-error" @click="throwTestError">送出測試錯誤</button>
    </div>
  </main>
</template>
