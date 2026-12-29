import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'

vi.mock('../../src/sentry', () => ({
  Sentry: { captureMessage: vi.fn() },
  record: vi.fn(),
}))

import App from '../../src/App.vue'
import { Sentry, record } from '../../src/sentry'
import { canMove, createInitialPieces, DELTAS, isSolved, COLS, ROWS, type Direction, type Piece } from '../../src/game/board'

type Step = { piece: string; dir: Direction }

/** BFS 求最短解（同 e2e 的 solve()；e2e/helpers 會載入 Playwright，所以這裡另寫一份）。 */
function solve(): Step[] {
  const key = (ps: Piece[]) => {
    const grid = Array<string>(COLS * ROWS).fill('.')
    for (const p of ps) for (let dy = 0; dy < p.h; dy++) for (let dx = 0; dx < p.w; dx++) grid[(p.y + dy) * COLS + p.x + dx] = `${p.w}${p.h}`
    return grid.join('')
  }
  const start = createInitialPieces()
  const seen = new Set([key(start)])
  const queue: { pieces: Piece[]; path: Step[] }[] = [{ pieces: start, path: [] }]
  while (queue.length) {
    const { pieces, path } = queue.shift()!
    if (isSolved(pieces)) return path
    for (const piece of pieces) {
      for (const dir of Object.keys(DELTAS) as Direction[]) {
        if (!canMove(pieces, piece, dir)) continue
        const [dx, dy] = DELTAS[dir]
        const next = pieces.map((p) => (p.id === piece.id ? { ...p, x: p.x + dx, y: p.y + dy } : p))
        const k = key(next)
        if (seen.has(k)) continue
        seen.add(k)
        queue.push({ pieces: next, path: [...path, { piece: piece.id, dir }] })
      }
    }
  }
  throw new Error('no solution')
}

const ARROWS: Record<Direction, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
const SOLUTION = solve()

let wrapper: VueWrapper
const piece = (id: string) => wrapper.get(`[data-piece="${id}"]`)

async function play(steps: Step[]) {
  let selected: string | null = null
  for (const step of steps) {
    if (step.piece !== selected) {
      await piece(step.piece).trigger('click')
      selected = step.piece
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ARROWS[step.dir] }))
    await flushPromises()
  }
}

beforeEach(() => {
  vi.mocked(record).mockClear()
  vi.mocked(Sentry.captureMessage).mockClear()
  wrapper = mount(App, { attachTo: document.body })
})

afterEach(() => wrapper.unmount())

describe('App 文案', () => {
  it('提示寫「把曹操移到底部的出口」，不再說「從出口離開」', () => {
    const hint = wrapper.get('.hint').text()
    expect(hint).toContain('把曹操移到底部的出口即過關')
    expect(hint).not.toContain('離開')
  })
})

describe('鍵盤與報讀', () => {
  it('空格是可聚焦的 button，帶有 aria-label 與 data-sentry-id', () => {
    const cells = wrapper.findAll('.cell')
    expect(cells).toHaveLength(2)
    for (const cell of cells) {
      expect(cell.element.tagName).toBe('BUTTON')
      expect(cell.attributes('type')).toBe('button')
      expect(cell.attributes('data-sentry-id')).toMatch(/^cell-\d-\d$/)
      expect(cell.attributes('aria-label')).toMatch(/^空格（第 \d 欄、第 \d 列）$/)
      expect(cell.attributes('disabled')).toBeUndefined()
    }
    expect(wrapper.find('[data-sentry-id="cell-1-4"]').attributes('aria-label')).toBe('空格（第 2 欄、第 5 列）')
  })

  it('選取中的棋子 aria-pressed 為 true，其他為 false', async () => {
    expect(piece('caocao').attributes('aria-pressed')).toBe('false')
    await piece('caocao').trigger('click')
    expect(piece('caocao').attributes('aria-pressed')).toBe('true')
    expect(piece('caocao').classes()).toContain('piece--selected')
    await piece('soldier3').trigger('click')
    expect(piece('caocao').attributes('aria-pressed')).toBe('false')
    expect(piece('soldier3').attributes('aria-pressed')).toBe('true')
  })

  it('狀態列是 aria-live 區域，無法移動與已送出的訊息都出現在裡面', async () => {
    const status = wrapper.get('.status')
    expect(status.attributes('role')).toBe('status')
    expect(status.attributes('aria-live')).toBe('polite')

    await piece('caocao').trigger('click')
    await wrapper.get('[data-sentry-id="move-up"]').trigger('click')
    expect(status.text()).toContain('曹操 無法往該方向移動')

    await wrapper.get('[data-sentry-id="report-state"]').trigger('click')
    expect(status.text()).toContain('已送出狀態回報')
  })

  it('點空格（Enter／Space 會觸發同一個 click）可以移動相鄰的已選棋子', async () => {
    await piece('soldier3').trigger('click')
    await wrapper.get('[data-sentry-id="cell-1-4"]').trigger('click')
    expect(wrapper.get('.status').text()).toContain('步數：1')
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ category: 'game.move', message: '兵 往 right 移動' }))
  })
})

/** 盤面按鈕在 DOM 裡的順序（棋子用 data-piece、空格用 data-sentry-id）。 */
const boardOrder = () =>
  wrapper.findAll('.board > button').map((b) => b.attributes('data-piece') ?? b.attributes('data-sentry-id'))

describe('Tab 順序與焦點', () => {
  it('棋子與空格依盤面閱讀順序（左上角先列後欄）排列在 DOM 裡', () => {
    expect(boardOrder()).toEqual([
      'zhangfei', 'caocao', 'zhaoyun',
      'machao', 'guanyu', 'huangzhong',
      'soldier1', 'soldier2',
      'soldier3', 'cell-1-4', 'cell-2-4', 'soldier4',
    ])
  })

  it('橫向移動後 DOM 順序跟著新位置重排', async () => {
    await piece('soldier3').trigger('click')
    await wrapper.get('[data-sentry-id="cell-1-4"]').trigger('click')
    expect(boardOrder().slice(-4)).toEqual(['cell-0-4', 'soldier3', 'cell-2-4', 'soldier4'])
  })

  it('往下移一列後排到下一列，原位置換成空格', async () => {
    await piece('soldier1').trigger('click')
    await wrapper.get('[data-sentry-id="move-down"]').trigger('click')
    expect(boardOrder().slice(-7)).toEqual(['huangzhong', 'cell-1-3', 'soldier2', 'soldier3', 'soldier1', 'cell-2-4', 'soldier4'])
  })

  it('聚焦空格按 Enter／Space（click）移動後，焦點移到移動的棋子且保持選取', async () => {
    await piece('soldier3').trigger('click')
    const cell = wrapper.get<HTMLButtonElement>('[data-sentry-id="cell-1-4"]')
    cell.element.focus()
    expect(document.activeElement).toBe(cell.element)

    await cell.trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-sentry-id="cell-1-4"]').exists()).toBe(false)
    expect(document.activeElement).toBe(piece('soldier3').element)
    expect(piece('soldier3').attributes('aria-pressed')).toBe('true')
  })

  it('焦點在棋子上用鍵盤方向鍵移動、即使棋子在 DOM 裡換了位置，焦點仍在該棋子上', async () => {
    await piece('soldier1').trigger('click')
    ;(piece('soldier1').element as HTMLButtonElement).focus()
    const before = boardOrder().indexOf('soldier1')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
    await flushPromises()

    expect(piece('soldier1').attributes('style')).toContain('grid-row: 5')
    expect(boardOrder().indexOf('soldier1')).toBeGreaterThan(before + 1)
    expect(document.activeElement).toBe(piece('soldier1').element)
    expect(piece('soldier1').attributes('aria-pressed')).toBe('true')
  })

  it('焦點掉到 body 時（例如棋子節點被移動），移動後也把焦點交回棋子', async () => {
    await piece('soldier3').trigger('click')
    ;(document.activeElement as HTMLElement | null)?.blur()
    expect(document.activeElement).toBe(document.body)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    await flushPromises()

    expect(document.activeElement).toBe(piece('soldier3').element)
  })

  it('用下方方向按鈕移動時，焦點留在方向按鈕上', async () => {
    await piece('soldier3').trigger('click')
    const right = wrapper.get<HTMLButtonElement>('[data-sentry-id="move-right"]')
    right.element.focus()

    await right.trigger('click')
    await flushPromises()

    expect(wrapper.get('.status').text()).toContain('步數：1')
    expect(document.activeElement).toBe(right.element)
  })

  it('無法移動時不改變焦點', async () => {
    await piece('caocao').trigger('click')
    const cell = wrapper.get<HTMLButtonElement>('[data-sentry-id="cell-1-4"]')
    cell.element.focus()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))
    await flushPromises()
    expect(document.activeElement).toBe(cell.element)
  })
})

describe('過關', () => {
  it('過關前沒有橫幅，棋子可以點', () => {
    expect(wrapper.find('.banner').exists()).toBe(false)
    expect(wrapper.get('.board').classes()).not.toContain('board--solved')
    expect(piece('caocao').attributes('disabled')).toBeUndefined()
  })

  it('過關後顯示橫幅（步數）與「再玩一次」，棋子與空格停用，焦點移到「再玩一次」', async () => {
    await play(SOLUTION)

    expect(Sentry.captureMessage).toHaveBeenCalledWith(`華容道過關（${SOLUTION.length} 步）`, 'info')
    expect(wrapper.get('.status').text()).toContain('過關！')

    const banner = wrapper.get('.banner')
    expect(banner.get('h2').text()).toBe('恭喜破關')
    expect(banner.text()).toContain(`共 ${SOLUTION.length} 步`)
    const again = banner.get('[data-sentry-id="play-again"]')
    expect(again.text()).toBe('再玩一次')
    expect(document.activeElement).toBe(again.element)

    expect(wrapper.get('.board').classes()).toContain('board--solved')
    for (const p of wrapper.findAll('[data-piece]')) expect(p.attributes('disabled')).toBeDefined()
    for (const c of wrapper.findAll('.cell')) expect(c.attributes('disabled')).toBeDefined()
    // 停用的棋子不會被選取
    await piece('soldier1').trigger('click')
    expect(piece('soldier1').attributes('aria-pressed')).toBe('false')
  })

  it('按「再玩一次」回到初始盤面，並記錄 game.reset「再玩一次」', async () => {
    await play(SOLUTION)
    vi.mocked(record).mockClear()

    await wrapper.get('[data-sentry-id="play-again"]').trigger('click')

    expect(wrapper.find('.banner').exists()).toBe(false)
    expect(wrapper.get('.status').text()).toContain('步數：0')
    expect(wrapper.get('.status').text()).not.toContain('過關！')
    expect(piece('caocao').attributes('disabled')).toBeUndefined()
    expect(piece('caocao').attributes('style')).toContain('grid-column: 2 / span 2')
    expect(record).toHaveBeenCalledTimes(1)
    expect(record).toHaveBeenCalledWith({ category: 'game.reset', message: '再玩一次' })
  })
})

describe('重新開始', () => {
  it('按「重新開始」記錄 game.reset「重新開始」（不會把 click 事件當成訊息）', async () => {
    await piece('soldier3').trigger('click')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    await flushPromises()
    vi.mocked(record).mockClear()

    await wrapper.get('[data-sentry-id="reset"]').trigger('click')

    expect(record).toHaveBeenCalledWith({ category: 'game.reset', message: '重新開始' })
    expect(wrapper.get('.status').text()).toContain('步數：0')
  })
})

describe('既有定位屬性', () => {
  it('每個可點擊元素都有 data-sentry-id，棋子保有 data-piece', () => {
    const buttons = wrapper.findAll('button')
    for (const b of buttons) expect(b.attributes('data-sentry-id'), b.html()).toBeTruthy()
    expect(wrapper.findAll('[data-piece]')).toHaveLength(10)
  })
})
