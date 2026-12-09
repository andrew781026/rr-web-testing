export const COLS = 4
export const ROWS = 5

export type Direction = 'up' | 'down' | 'left' | 'right'

export interface Piece {
  id: string
  name: string
  x: number
  y: number
  w: number
  h: number
}

export const DELTAS: Record<Direction, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
}

/** 經典開局「橫刀立馬」 */
export function createInitialPieces(): Piece[] {
  return [
    { id: 'caocao', name: '曹操', x: 1, y: 0, w: 2, h: 2 },
    { id: 'zhangfei', name: '張飛', x: 0, y: 0, w: 1, h: 2 },
    { id: 'zhaoyun', name: '趙雲', x: 3, y: 0, w: 1, h: 2 },
    { id: 'machao', name: '馬超', x: 0, y: 2, w: 1, h: 2 },
    { id: 'guanyu', name: '關羽', x: 1, y: 2, w: 2, h: 1 },
    { id: 'huangzhong', name: '黃忠', x: 3, y: 2, w: 1, h: 2 },
    { id: 'soldier1', name: '兵', x: 1, y: 3, w: 1, h: 1 },
    { id: 'soldier2', name: '兵', x: 2, y: 3, w: 1, h: 1 },
    { id: 'soldier3', name: '兵', x: 0, y: 4, w: 1, h: 1 },
    { id: 'soldier4', name: '兵', x: 3, y: 4, w: 1, h: 1 },
  ]
}

function overlaps(a: Omit<Piece, 'id' | 'name'>, b: Piece) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

export function canMove(pieces: Piece[], piece: Piece, dir: Direction): boolean {
  const [dx, dy] = DELTAS[dir]
  const next = { x: piece.x + dx, y: piece.y + dy, w: piece.w, h: piece.h }
  if (next.x < 0 || next.y < 0 || next.x + next.w > COLS || next.y + next.h > ROWS) return false
  return pieces.every((other) => other.id === piece.id || !overlaps(next, other))
}

/** 曹操移到下方出口（底部中間兩格）即過關 */
export function isSolved(pieces: Piece[]): boolean {
  const caocao = pieces.find((p) => p.id === 'caocao')
  return caocao?.x === 1 && caocao.y === ROWS - 2
}

/** 點擊空格時，判斷它位於選取棋子的哪個方向（必須緊鄰）。 */
export function directionToCell(piece: Piece, cx: number, cy: number): Direction | null {
  const inCols = cx >= piece.x && cx < piece.x + piece.w
  const inRows = cy >= piece.y && cy < piece.y + piece.h
  if (inCols && cy === piece.y - 1) return 'up'
  if (inCols && cy === piece.y + piece.h) return 'down'
  if (inRows && cx === piece.x - 1) return 'left'
  if (inRows && cx === piece.x + piece.w) return 'right'
  return null
}
