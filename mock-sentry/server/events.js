import { createHash, randomUUID } from 'node:crypto'
import { toIso } from './envelope.js'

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

/** Last exception is the one actually thrown (earlier ones are its causes). */
function mainException(raw) {
  return raw.exception?.values?.at(-1) ?? null
}

/**
 * Exceptions with their stack frames, most recent call first
 * (Sentry sends frames oldest-first).
 */
function extractExceptions(raw) {
  return (raw.exception?.values ?? [])
    .map((e) => ({
      type: e.type ?? null,
      value: e.value ?? null,
      frames: (e.stacktrace?.frames ?? [])
        .map((f) => ({
          function: f.function ?? null,
          filename: f.filename ?? f.abs_path ?? null,
          lineno: f.lineno ?? null,
          colno: f.colno ?? null,
          inApp: f.in_app !== false,
        }))
        .reverse(),
    }))
    .reverse()
}

function extractTitle(raw) {
  const exception = mainException(raw)
  // captureMessage with a synthetic stacktrace arrives as an exception without `type`
  if (exception && !exception.type && exception.value) return exception.value
  if (exception) return `${exception.type ?? 'Error'}: ${exception.value ?? ''}`.trim()
  if (typeof raw.message === 'string') return raw.message
  return raw.message?.formatted ?? raw.logentry?.message ?? '(no message)'
}

/** Strip query strings / cache busters so the same code location groups together. */
function cleanFilename(filename) {
  return (filename ?? '').replace(/[?#].*$/, '')
}

/** Numbers in messages (step counts, ids) shouldn't split an issue. */
function normalizeText(text) {
  return text.replace(/\d+/g, '<n>')
}

/**
 * Group key for an event, a simplified version of Sentry's grouping:
 * custom `fingerprint` > exception type + top in-app frame > normalised title.
 */
function fingerprintOf(raw, title) {
  if (Array.isArray(raw.fingerprint) && !raw.fingerprint.includes('{{ default }}')) {
    return raw.fingerprint.join('|')
  }
  const exception = mainException(raw)
  if (exception?.type) {
    const frames = exception.stacktrace?.frames ?? []
    const top = [...frames].reverse().find((f) => f.in_app !== false) ?? frames.at(-1)
    if (top) return `${exception.type}|${cleanFilename(top.filename)}|${top.function ?? ''}`
    return `${exception.type}|${normalizeText(exception.value ?? '')}`
  }
  return `message|${normalizeText(title)}`
}

export function toStoredEvent(projectId, raw) {
  const title = extractTitle(raw)
  const fingerprint = fingerprintOf(raw, title)
  return {
    id: raw.event_id ?? randomUUID().replaceAll('-', ''),
    projectId,
    issueId: createHash('sha1').update(`${projectId}|${fingerprint}`).digest('hex').slice(0, 12),
    title,
    level: raw.level ?? 'error',
    platform: raw.platform ?? null,
    environment: raw.environment ?? null,
    url: raw.request?.url ?? null,
    replayId: raw.tags?.replayId ?? raw.contexts?.replay?.replay_id ?? null,
    timestamp: toIso(raw.timestamp) ?? new Date().toISOString(),
    receivedAt: new Date().toISOString(),
    exceptions: extractExceptions(raw),
    breadcrumbs: extractBreadcrumbs(raw),
    raw,
  }
}

/** List-view shape of an event (no breadcrumbs / raw payload). */
export function summarizeEvent({ breadcrumbs, raw, exceptions, ...summary }) {
  return { ...summary, breadcrumbCount: breadcrumbs.length }
}
