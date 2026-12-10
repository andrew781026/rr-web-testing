import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Keeps a JSON snapshot of the in-memory store on disk, so data survives a server restart.
 *   MOCK_SENTRY_DATA_DIR   where to keep it (default: mock-sentry/.data)
 *   MOCK_SENTRY_PERSIST=0  turn persistence off (memory only, as before)
 * Writes are debounced and atomic (write a temp file, then rename).
 */
export function createStorage({ dir, enabled, delay = 1000 }) {
  const file = join(dir, 'store.json')
  let timer = null
  let getSnapshot = null

  function writeNow() {
    clearTimeout(timer)
    timer = null
    if (!enabled || !getSnapshot) return
    mkdirSync(dir, { recursive: true })
    const tmp = `${file}.tmp`
    writeFileSync(tmp, JSON.stringify(getSnapshot()))
    renameSync(tmp, file)
  }

  return {
    enabled,
    file,
    /** The saved snapshot, or null when there is none (or it can't be read). */
    load() {
      if (!enabled || !existsSync(file)) return null
      try {
        return JSON.parse(readFileSync(file, 'utf8'))
      } catch (err) {
        console.warn(`[mock-sentry] ignoring unreadable ${file}:`, err.message)
        return null
      }
    },
    /** Schedule a save; `snapshot` builds what to write. */
    save(snapshot) {
      getSnapshot = snapshot
      if (enabled && !timer) timer = setTimeout(writeNow, delay)
    },
    /** Write any pending save right away (on shutdown). */
    flush: writeNow,
    clear() {
      clearTimeout(timer)
      timer = null
      if (enabled) rmSync(file, { force: true })
    },
  }
}
