import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { MOCK_SENTRY_API } from '../urls'
import { canMove, createInitialPieces, isSolved, COLS, ROWS, type Direction, type Piece } from '../../huarongdao/src/game/board'

export interface StoredEvent {
  id: string
  issueId: string
  projectId: string
  replayId: string | null
  title: string
  level: string
  breadcrumbCount: number
}

export interface StoredBreadcrumb {
  category: string | null
  level: string
  message: string | null
  data: Record<string, unknown> | null
}

/**
 * Test details carrying a plain-language description of what the test verifies; it is shown in
 * the HTML report and in the CI run summary (see summary-reporter.ts). Every test should have one:
 *   test('title', about('what it checks'), async ({ page }) => { ... })
 */
export const about = (description: string) => ({ annotation: { type: 'description', description } })

/**
 * Attaches a named full-page screenshot to the HTML report, so a passing run can be inspected
 * afterwards too (CI uploads the report as the `playwright-report` artifact).
 */
export async function snap(page: Page, name: string) {
  await test.info().attach(name, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
}

export async function clearEvents(request: APIRequestContext) {
  const res = await request.delete(`${MOCK_SENTRY_API}/api/events`)
  expect(res.ok()).toBeTruthy()
}

/** The SDK sends asynchronously, so poll mock-sentry until an event matching `title` shows up. */
export async function waitForEvent(request: APIRequestContext, title: string | RegExp): Promise<StoredEvent> {
  const matches = (e: StoredEvent) => (typeof title === 'string' ? e.title === title : title.test(e.title))
  let found: StoredEvent | undefined
  await expect
    .poll(async () => {
      const events: StoredEvent[] = await (await request.get(`${MOCK_SENTRY_API}/api/events`)).json()
      found = events.find(matches)
      return !!found
    }, { message: `event "${title}" never reached mock-sentry`, timeout: 10_000 })
    .toBe(true)
  return found!
}

/** Poll a mock-sentry API path until `check` returns a value (anything but undefined/false). */
export async function waitForApi<T, R>(
  request: APIRequestContext,
  path: string,
  check: (body: T) => R | undefined | false,
  message: string,
  timeout = 15_000,
): Promise<R> {
  let result: R | undefined | false
  await expect
    .poll(async () => {
      result = check(await (await request.get(`${MOCK_SENTRY_API}${path}`)).json())
      return result !== undefined && result !== false
    }, { message, timeout })
    .toBe(true)
  return result as R
}

export async function getBreadcrumbs(request: APIRequestContext, id: string): Promise<StoredBreadcrumb[]> {
  const event = await (await request.get(`${MOCK_SENTRY_API}/api/events/${id}`)).json()
  return event.breadcrumbs
}

export interface Step {
  piece: string
  dir: Direction
}

const DIRS: Direction[] = ['up', 'down', 'left', 'right']
const DELTA: Record<Direction, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

/** Pieces of the same shape are interchangeable, so key states by shape layout. */
function stateKey(pieces: Piece[]) {
  const grid = Array<string>(COLS * ROWS).fill('.')
  for (const p of pieces) {
    const shape = p.id === 'caocao' ? 'C' : `${p.w}${p.h}`
    for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) grid[y * COLS + x] = shape
  }
  return grid.join('')
}

/** Breadth-first search for the shortest single-step solution, using the game's own rules. */
export function solve(start: Piece[] = createInitialPieces()): Step[] {
  const seen = new Set([stateKey(start)])
  let frontier: { pieces: Piece[]; path: Step[] }[] = [{ pieces: start, path: [] }]

  while (frontier.length) {
    const next: typeof frontier = []
    for (const { pieces, path } of frontier) {
      for (const piece of pieces) {
        for (const dir of DIRS) {
          if (!canMove(pieces, piece, dir)) continue
          const [dx, dy] = DELTA[dir]
          const moved = pieces.map((p) => (p.id === piece.id ? { ...p, x: p.x + dx, y: p.y + dy } : p))
          const key = stateKey(moved)
          if (seen.has(key)) continue
          seen.add(key)
          const steps = [...path, { piece: piece.id, dir }]
          if (isSolved(moved)) return steps
          next.push({ pieces: moved, path: steps })
        }
      }
    }
    frontier = next
  }
  throw new Error('no solution found')
}
