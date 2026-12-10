/** Item types whose payload is a single JSON document. */
const JSON_ITEM_TYPES = new Set(['event', 'transaction', 'replay_event', 'span', 'log'])

/**
 * Parse a Sentry envelope (https://develop.sentry.dev/sdk/envelopes/).
 * Works on a Buffer because some items (e.g. replay recordings) are binary
 * and must be sliced by their declared `length`.
 *
 * Each item keeps its raw `body` (Buffer); JSON item types also get a parsed `payload`.
 */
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
  const items = []

  while (pos < buf.length) {
    const headerLine = readLine().toString('utf8').trim()
    if (!headerLine) continue
    const itemHeader = JSON.parse(headerLine)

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
