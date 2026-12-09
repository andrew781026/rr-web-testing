import { toIso } from './envelope.js'

/**
 * Web Vitals thresholds (good ≤ first, poor > second), per web.dev.
 * Units: ms, except CLS which is unitless.
 */
export const VITALS = {
  lcp: { label: 'LCP', unit: 'ms', thresholds: [2500, 4000] },
  inp: { label: 'INP', unit: 'ms', thresholds: [200, 500] },
  cls: { label: 'CLS', unit: '', thresholds: [0.1, 0.25] },
  fcp: { label: 'FCP', unit: 'ms', thresholds: [1800, 3000] },
  ttfb: { label: 'TTFB', unit: 'ms', thresholds: [800, 1800] },
}

export function rate(name, value) {
  const [good, poor] = VITALS[name].thresholds
  return value <= good ? 'good' : value <= poor ? 'needs-improvement' : 'poor'
}

function pageOf(url) {
  try {
    return new URL(url).pathname
  } catch {
    return url ?? '(unknown)'
  }
}

/**
 * Pageload transactions carry LCP/CLS/FCP/TTFB in `measurements`
 * (when span streaming is off, which is the browser SDK default).
 */
export function samplesFromTransaction(projectId, tx) {
  const measurements = tx.measurements ?? {}
  const page = tx.transaction ?? pageOf(tx.request?.url)
  return Object.keys(VITALS)
    .filter((name) => typeof measurements[name]?.value === 'number')
    .map((name) => ({
      projectId,
      name,
      value: measurements[name].value,
      page,
      timestamp: toIso(tx.timestamp) ?? new Date().toISOString(),
    }))
}

/** Span attributes are either plain values (v1 `data`) or `{ value, type }` objects (v2 `attributes`). */
function plainAttributes(span) {
  const attrs = { ...(span.data ?? {}), ...(span.attributes ?? {}) }
  return Object.fromEntries(
    Object.entries(attrs).map(([k, v]) => [k, typeof v === 'object' && v !== null && 'value' in v ? v.value : v]),
  )
}

/**
 * With span streaming (the default in @sentry/browser v11) every vital is a span attribute
 * `browser.web_vital.<name>.value`: FCP/TTFB on the pageload span, LCP/CLS/INP on their own spans.
 */
export function samplesFromSpan(projectId, span) {
  const attrs = plainAttributes(span)
  const samples = []
  for (const [key, value] of Object.entries(attrs)) {
    const match = /^browser\.web_vital\.(\w+)\.value$/.exec(key)
    if (!match || !(match[1] in VITALS) || typeof value !== 'number') continue
    samples.push({
      projectId,
      name: match[1],
      value,
      // standalone LCP/CLS/INP spans have no URL; resolved later through their pageload span
      page: attrs['url.full'] ? pageOf(attrs['url.full']) : null,
      segmentId: attrs['sentry.pageload.span_id'] ?? attrs['sentry.segment.id'] ?? null,
      timestamp: toIso(span.end_timestamp ?? span.timestamp) ?? new Date().toISOString(),
    })
  }
  return samples
}

/** Spans of a pageload share `sentry.segment.id`; any of them with a URL tells us the page. */
export function pageHintFromSpan(span) {
  const attrs = plainAttributes(span)
  const segmentId = attrs['sentry.segment.id']
  return segmentId && attrs['url.full'] ? [segmentId, pageOf(attrs['url.full'])] : null
}

/** 75th percentile, which is how Web Vitals are assessed. */
function p75(values) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.75) - 1)]
}

/** Per-page p75 for each vital. `pageOfSegment` maps a pageload span id to its page. */
export function summarizeVitals(samples, pageOfSegment = () => null) {
  const pages = new Map()
  for (const s of samples) {
    const page = s.page ?? pageOfSegment(s.segmentId) ?? '(unknown)'
    if (!pages.has(page)) pages.set(page, {})
    ;(pages.get(page)[s.name] ??= []).push(s.value)
  }
  return [...pages.entries()].map(([page, byName]) => ({
    page,
    vitals: Object.fromEntries(
      Object.entries(byName).map(([name, values]) => {
        const value = p75(values)
        return [name, { p75: value, count: values.length, rating: rate(name, value) }]
      }),
    ),
  }))
}
