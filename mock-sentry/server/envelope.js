import { randomUUID } from 'node:crypto'

/**
 * Parse a Sentry envelope (https://develop.sentry.dev/sdk/envelopes/).
 * Works on a Buffer because some items (e.g. replay recordings) are binary
 * and must be sliced by their declared `length`.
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
    if (itemHeader.type === 'event' || itemHeader.type === 'transaction') {
      try {
        payload = JSON.parse(body.toString('utf8'))
      } catch {
        payload = null
      }
    }
    items.push({ header: itemHeader, payload })
  }

  return { header, items }
}

/** Sentry timestamps are either epoch seconds or ISO strings; normalise to ISO. */
function toIso(ts) {
  if (ts == null) return null
  const date = typeof ts === 'number' ? new Date(ts * 1000) : new Date(ts)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Breadcrumbs arrive as `{ values: [...] }` (current SDKs) or a bare array. */
function extractBreadcrumbs(raw) {
  const list = Array.isArray(raw.breadcrumbs) ? raw.breadcrumbs : (raw.breadcrumbs?.values ?? [])
  return list.map((b) => ({
    timestamp: toIso(b.timestamp),
    type: b.type ?? 'default',
    category: b.category ?? null,
    level: b.level ?? 'info',
    message: b.message ?? null,
    data: b.data ?? null,
  }))
}

function extractTitle(raw) {
  const exception = raw.exception?.values?.at(-1)
  // captureMessage with a synthetic stacktrace arrives as an exception without `type`
  if (exception && !exception.type && exception.value) return exception.value
  if (exception) return `${exception.type ?? 'Error'}: ${exception.value ?? ''}`.trim()
  if (typeof raw.message === 'string') return raw.message
  return raw.message?.formatted ?? raw.logentry?.message ?? '(no message)'
}

export function toStoredEvent(projectId, raw) {
  return {
    id: raw.event_id ?? randomUUID().replaceAll('-', ''),
    projectId,
    title: extractTitle(raw),
    level: raw.level ?? 'error',
    platform: raw.platform ?? null,
    url: raw.request?.url ?? null,
    timestamp: toIso(raw.timestamp) ?? new Date().toISOString(),
    receivedAt: new Date().toISOString(),
    breadcrumbs: extractBreadcrumbs(raw),
    raw,
  }
}
