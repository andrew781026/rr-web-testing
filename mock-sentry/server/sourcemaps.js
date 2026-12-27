import { originalPositionFor, TraceMap } from '@jridgewell/trace-mapping'

/**
 * Maps stack frames back to the original source with the app's source maps, like Sentry does for
 * uploaded artifacts. Browsers report positions in the code they ran: Vite's dev server sends each
 * module already transformed (`src/App.vue` compiled to JS, with an inline `data:` source map), and
 * `vite build` sends bundled, minified chunks (`assets/index-<hash>.js` with a `.map` next to it).
 *
 * The frame's script is fetched from its URL, its `sourceMappingURL` (inline data URL, a relative /
 * absolute `.map`, or the `SourceMap` header; `<script>.map` as a last resort) is read and the
 * position resolved with @jridgewell/trace-mapping. Minified function names are guessed back from
 * the original source. Anything that fails (no URL, no map, timeout, unreachable host, not allowed)
 * leaves the frame as it was, so ingesting never breaks.
 *
 * Which URLs may be fetched (the ingest endpoint is public, so events must not make the server
 * request arbitrary addresses):
 *   MOCK_SENTRY_SOURCEMAP_ORIGINS  comma-separated origins (e.g. https://demo.example.com), or `*`;
 *                                  unset: only the origin of the page that sent the event (`request.url`)
 *   MOCK_SENTRY_SOURCEMAPS=0       turn source mapping off entirely
 */

/** Settings (mutable, so tests can change them). */
export const sourceMapOptions = {
  enabled: !['0', 'false', 'off'].includes(String(process.env.MOCK_SENTRY_SOURCEMAPS ?? '').toLowerCase()),
  /** null: same origin as the event's page; ['*']: anything http(s); otherwise these origins */
  origins: parseOrigins(process.env.MOCK_SENTRY_SOURCEMAP_ORIGINS),
  /** per request (script, then map) */
  timeoutMs: 3000,
  /** for a whole event: frames not mapped by then keep their raw position */
  budgetMs: 4000,
  /** Dev servers change a module's content under the same URL (HMR), so cached maps expire… */
  ttlMs: 60_000,
  /** …and failures expire sooner, so a briefly unreachable host doesn't keep events unmapped. */
  failureTtlMs: 5_000,
  maxBytes: 20 * 1024 * 1024,
  /** frames / distinct scripts looked at per event */
  maxFrames: 100,
  maxScripts: 10,
}
const MAX_CACHE = 200

function parseOrigins(value) {
  if (!value?.trim()) return null
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s === '*' ? s : originOf(s)))
    .filter(Boolean)
}

function originOf(url) {
  try {
    const u = new URL(url)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin : null
  } catch {
    return null
  }
}

/** Cloud metadata endpoints never serve scripts. */
const BLOCKED_HOSTS = new Set(['169.254.169.254', 'metadata.google.internal', '[fd00:ec2::254]'])

/** Whether `url` may be fetched for an event sent from `pageUrl`. */
export function isAllowed(url, pageUrl) {
  const origin = originOf(url)
  if (!origin || BLOCKED_HOSTS.has(new URL(url).hostname)) return false
  const { origins } = sourceMapOptions
  if (!origins) return origin === originOf(pageUrl)
  return origins.includes('*') || origins.includes(origin)
}

/** script URL → { at, failed, map: Promise<TraceMap | null> } */
const cache = new Map()

/** Forget every cached source map. */
export function clearSourceMapCache() {
  cache.clear()
}

/** GET as text, giving up on non-2xx, redirects, timeouts and bodies over `maxBytes`. */
async function fetchText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(sourceMapOptions.timeoutMs), redirect: 'error' })
  if (!res.ok) {
    await res.body?.cancel()
    return null
  }
  const { maxBytes } = sourceMapOptions
  if (Number(res.headers.get('content-length')) > maxBytes) {
    await res.body?.cancel()
    throw new Error(`larger than ${maxBytes} bytes`)
  }
  const chunks = []
  let size = 0
  for await (const chunk of res.body) {
    size += chunk.length
    if (size > maxBytes) throw new Error(`larger than ${maxBytes} bytes`)
    chunks.push(chunk)
  }
  return { text: Buffer.concat(chunks).toString('utf8'), headers: res.headers }
}

function decodeDataUrl(url) {
  const match = /^data:([^,]*?)(;base64)?,(.*)$/s.exec(url)
  if (!match) return null
  return match[2] ? Buffer.from(match[3], 'base64').toString('utf8') : decodeURIComponent(match[3])
}

/** The last `//# sourceMappingURL=` comment (bundles may contain the string in earlier code). */
function sourceMappingUrlOf(script) {
  const matches = [...script.matchAll(/[#@]\s*sourceMappingURL=([^\s'"*]+)/g)]
  return matches.at(-1)?.[1] ?? null
}

function parseMap(json, mapUrl) {
  if (!json) return null
  const raw = JSON.parse(json.replace(/^\)\]\}'[^\n]*\n/, ''))
  if (raw.sections) return null // index maps aren't produced by Vite
  return new TraceMap(raw, mapUrl)
}

async function loadMap(scriptUrl, pageUrl) {
  const script = await fetchText(scriptUrl)
  if (!script) return null
  const ref = sourceMappingUrlOf(script.text) ?? script.headers.get('sourcemap') ?? script.headers.get('x-sourcemap')
  if (ref?.startsWith('data:')) return parseMap(decodeDataUrl(ref), scriptUrl)
  const mapUrl = new URL(ref ?? `${scriptUrl.replace(/[?#].*$/, '')}.map`, scriptUrl).href
  if (!isAllowed(mapUrl, pageUrl)) return null
  const map = await fetchText(mapUrl)
  // an SPA fallback answers a missing .map with index.html
  if (!map || !map.text.trimStart().startsWith('{')) return null
  return parseMap(map.text, mapUrl)
}

/** The script's map, shared by concurrent lookups and cached (failures for a shorter time). */
function mapFor(scriptUrl, pageUrl) {
  const hit = cache.get(scriptUrl)
  const ttl = hit?.failed ? Math.min(sourceMapOptions.ttlMs, sourceMapOptions.failureTtlMs) : sourceMapOptions.ttlMs
  if (hit && Date.now() - hit.at < ttl) return hit.map
  const entry = { at: Date.now(), failed: false, map: null }
  entry.map = loadMap(scriptUrl, pageUrl)
    .catch((err) => {
      console.warn(`[mock-sentry] source map for ${scriptUrl} unavailable:`, err.message)
      return null
    })
    .then((map) => {
      if (!map) entry.failed = true
      return map
    })
  cache.delete(scriptUrl)
  cache.set(scriptUrl, entry)
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value)
  return entry.map
}

const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'catch', 'with', 'return', 'function', 'new', 'typeof'])
const FUNCTION_PATTERNS = [
  /\bfunction\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/,
  /\b([A-Za-z_$][\w$]*)\s*[:=]\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/,
  /^\s*(?:async\s+)?(?:static\s+)?(?:get\s+|set\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/,
]

/**
 * The function enclosing `line` (1-based) in the original source, found by looking upwards for a
 * declaration, like stacktrace-gps does. Null when the source isn't in the map or nothing matches.
 */
function enclosingFunctionName(map, source, line) {
  const index = map.resolvedSources.indexOf(source)
  const content = index >= 0 ? map.sourcesContent?.[index] : null
  if (!content) return null
  const lines = content.split('\n')
  for (let i = line - 1; i >= 0 && i >= line - 40; i--) {
    for (const pattern of FUNCTION_PATTERNS) {
      const name = pattern.exec(lines[i] ?? '')?.[1]
      if (name && !KEYWORDS.has(name)) return name
    }
  }
  return null
}

/** `a`, `Xe`, `Object.m`: names a minifier made up (the readable part of the name is short). */
const looksMinified = (name) => !name || name === '?' || name === '<anonymous>' || /^[A-Za-z_$][\w$]{0,1}$/.test(name.split('.').at(-1))

/** One frame mapped to its original position, or the frame itself when that isn't possible. */
async function resolveFrame(frame, pageUrl, allowScript) {
  const url = frame.abs_path ?? frame.filename
  if (!url || !frame.lineno || !frame.colno || !isAllowed(url, pageUrl) || !allowScript(url)) return frame
  const map = await mapFor(url, pageUrl)
  if (!map) return frame
  // Sentry frames are 1-based for both; trace-mapping takes 1-based lines and 0-based columns.
  const pos = originalPositionFor(map, { line: frame.lineno, column: frame.colno - 1 })
  if (!pos.source || pos.line == null) return frame
  const fn = looksMinified(frame.function) ? (enclosingFunctionName(map, pos.source, pos.line) ?? frame.function) : frame.function
  return {
    ...frame,
    function: fn ?? null,
    filename: pos.source,
    abs_path: pos.source,
    lineno: pos.line,
    colno: (pos.column ?? 0) + 1,
    // where the browser reported it, kept for reference (and shown on hover in the viewer)
    generated: { filename: url, lineno: frame.lineno, colno: frame.colno, function: frame.function ?? null },
  }
}

/**
 * The event's `exception.values` with frames mapped to the original source, within the time budget.
 * Null when there is nothing to map (no frames, feature off); the raw payload is never changed.
 */
export async function symbolicateExceptions(raw) {
  const values = raw?.exception?.values
  if (!sourceMapOptions.enabled || !Array.isArray(values) || !values.some((e) => e.stacktrace?.frames?.length)) return null
  const pageUrl = raw.request?.url ?? null
  // cap the work one event can cause: frames (newest first) and distinct scripts
  const scripts = new Set()
  const allowScript = (url) => {
    if (scripts.has(url)) return true
    if (scripts.size >= sourceMapOptions.maxScripts) return false
    scripts.add(url)
    return true
  }
  // newest first: the thrown exception (last value) and its newest frames (last) get the budget
  let budget = sourceMapOptions.maxFrames
  const work = []
  for (let v = values.length - 1; v >= 0; v--) {
    const e = values[v]
    const frames = e.stacktrace?.frames
    if (!Array.isArray(frames)) {
      work[v] = Promise.resolve(e)
      continue
    }
    const resolved = []
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i]
      resolved[i] = budget-- > 0 ? resolveFrame(f, pageUrl, allowScript).catch(() => f) : f
    }
    work[v] = Promise.all(resolved).then((r) => ({ ...e, stacktrace: { ...e.stacktrace, frames: r } }))
  }
  let timer
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), sourceMapOptions.budgetMs)
  })
  const result = await Promise.race([Promise.all(work), timeout])
  clearTimeout(timer)
  if (!result) console.warn(`[mock-sentry] source maps took over ${sourceMapOptions.budgetMs} ms; keeping raw frames`)
  return result
}
