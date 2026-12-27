/** Item types whose payload is a single JSON document. */
const JSON_ITEM_TYPES = new Set(['event', 'transaction', 'replay_event', 'span', 'log'])

/**
 * Parse a Sentry envelope (https://develop.sentry.dev/sdk/envelopes/).
 * Works on a Buffer because some items (e.g. replay recordings) are binary
 * and must be sliced by their declared `length`.
 *
 * Each item keeps its raw `body` (Buffer); JSON item types also get a parsed `payload`.
 */
/** A JSON object (not null, an array or a primitive): what envelope headers and JSON items must be. */
export const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

export function parseEnvelope(buf) {
  let pos = 0

  function readLine() {
    let end = buf.indexOf(0x0a, pos)
    if (end === -1) end = buf.length
    const line = buf.subarray(pos, end)
    pos = end + 1
    return line
  }

  const header = JSON.parse(readLine().toString('utf8') || '{}')
  if (!isPlainObject(header)) throw new Error('envelope header is not an object')
  const items = []

  while (pos < buf.length) {
    const headerLine = readLine().toString('utf8').trim()
    if (!headerLine) continue
    const itemHeader = JSON.parse(headerLine)
    if (!isPlainObject(itemHeader)) throw new Error('item header is not an object')

    let body
    if (typeof itemHeader.length === 'number') {
      body = buf.subarray(pos, pos + itemHeader.length)
      pos += itemHeader.length
      if (buf[pos] === 0x0a) pos += 1
    } else {
      body = readLine()
    }

    let payload = null
    if (JSON_ITEM_TYPES.has(itemHeader.type)) {
      try {
        payload = JSON.parse(body.toString('utf8'))
      } catch {
        payload = null
      }
      // `null`, numbers, strings and arrays aren't events / spans / logs: the item is skipped
      if (!isPlainObject(payload)) payload = null
    }
    items.push({ header: itemHeader, body, payload })
  }

  return { header, items }
}

/** Sentry timestamps are either epoch seconds or ISO strings; normalise to ISO. */
export function toIso(ts) {
  if (ts == null) return null
  const date = typeof ts === 'number' ? new Date(ts * 1000) : new Date(ts)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}
