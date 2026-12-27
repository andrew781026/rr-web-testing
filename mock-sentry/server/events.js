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
function mainException(values) {
  return values?.at(-1) ?? null
}

/**
 * Exceptions with their stack frames, most recent call first
 * (Sentry sends frames oldest-first). `generated` is where the browser reported a frame
 * when sourcemaps.js mapped it back to the original source.
 */
function extractExceptions(values) {
  return (values ?? [])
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
          ...(f.generated ? { generated: f.generated } : {}),
        }))
        .reverse(),
    }))
    .reverse()
}

function extractTitle(raw, values) {
  const exception = mainException(values)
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
export function normalizeText(text) {
  return text.replace(/\d+/g, '<n>')
}

/**
 * Group key for an event, a simplified version of Sentry's grouping:
 * custom `fingerprint` > exception type + top in-app frame > normalised title.
 * Frames are the source-mapped ones: file and function only (no line numbers), so editing a
 * file doesn't split an issue, and with Vite's dev server the mapped file URL equals the
 * reported one (`/src/App.vue`), so dev issues group exactly as before source mapping.
 */
function fingerprintOf(raw, values, title) {
  if (Array.isArray(raw.fingerprint) && !raw.fingerprint.includes('{{ default }}')) {
    return raw.fingerprint.join('|')
  }
  const exception = mainException(values)
  if (exception?.type) {
    const frames = exception.stacktrace?.frames ?? []
    const top = [...frames].reverse().find((f) => f.in_app !== false) ?? frames.at(-1)
    if (top) return `${exception.type}|${cleanFilename(top.filename)}|${top.function ?? ''}`
    return `${exception.type}|${normalizeText(exception.value ?? '')}`
  }
  return `message|${normalizeText(title)}`
}

/**
 * @param exceptionValues `exception.values` with source-mapped frames (sourcemaps.js);
 *   defaults to the raw ones. `raw` itself is stored untouched.
 */
export function toStoredEvent(projectId, raw, exceptionValues = raw.exception?.values) {
  const title = extractTitle(raw, exceptionValues)
  const fingerprint = fingerprintOf(raw, exceptionValues, title)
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
    exceptions: extractExceptions(exceptionValues),
    breadcrumbs: extractBreadcrumbs(raw),
    raw,
  }
}

/** Library code (node_modules, Vite's pre-bundled deps) as opposed to the app's own. */
export const isLibraryFile = (filename) => !!filename && /node_modules|\.vite\/deps/.test(filename)

/** Path of a frame's file without the origin or Vite's `?v=` cache buster. */
function shortPath(filename) {
  try {
    return new URL(filename).pathname
  } catch {
    return cleanFilename(filename)
  }
}

/** "function · file:line" of the newest frame in the app's own code, like Sentry's culprit. */
export function culpritOf(event) {
  const frames = event.exceptions?.[0]?.frames ?? []
  const frame = frames.find((f) => f.inApp && !isLibraryFile(f.filename)) ?? frames[0]
  if (!frame) return null
  const file = frame.filename ? shortPath(frame.filename).replace(/^\//, '') : '(unknown)'
  return `${frame.function ?? '<anonymous>'} · ${file}${frame.lineno ? `:${frame.lineno}` : ''}`
}

/**
 * Who an event happened to: the SDK's `user` when the app sets one, otherwise its replay (one browser
 * session). Null when neither is known.
 */
export function userKeyOf(event) {
  const u = event.raw?.user
  return u?.id ?? u?.email ?? u?.username ?? u?.ip_address ?? event.replayId ?? null
}

/** List-view shape of an event (no breadcrumbs / raw payload). */
export function summarizeEvent({ breadcrumbs, raw, exceptions, ...summary }) {
  return { ...summary, breadcrumbCount: breadcrumbs.length }
}
