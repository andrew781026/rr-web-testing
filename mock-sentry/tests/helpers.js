import { createServer } from 'node:http'
import { encode } from '@jridgewell/sourcemap-codec'

/** Starts an HTTP server on a free port; `routes` maps a path to (req, res) => void. Counts requests per path. */
export async function serve(routes) {
  const hits = {}
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname
    hits[path] = (hits[path] ?? 0) + 1
    const route = routes[path]
    if (route) return route(req, res)
    // like an SPA host: unknown paths get index.html
    res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><html></html>')
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  return {
    base,
    hits,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.()
        server.close(resolve)
      }),
  }
}

export const text = (body, type = 'application/javascript', headers = {}) => (_req, res) =>
  res.writeHead(200, { 'Content-Type': type, ...headers }).end(body)

/**
 * A source map that maps generated line 3, column 4 (0-based) to line 87 column 2 of `source`,
 * like the `throw new Error(...)` in huarongdao's App.vue.
 */
export function sampleMap(source, sourcesContent) {
  return JSON.stringify({
    version: 3,
    sources: [source],
    ...(sourcesContent ? { sourcesContent: [sourcesContent] } : {}),
    names: [],
    mappings: encode([[], [], [[4, 0, 86, 2]]]),
  })
}

/** Generated code whose line 3 holds the mapped statement. */
export const GENERATED = 'const a = 1\nfunction throwTestError() {\n    throw new Error("x")\n}\n'

export const inlineComment = (map) =>
  `//# sourceMappingURL=data:application/json;base64,${Buffer.from(map).toString('base64')}\n`

/** A browser stack frame as the Sentry SDK sends it (1-based line and column). */
export const frame = (filename, extra = {}) => ({
  filename,
  function: 'throwTestError',
  in_app: true,
  lineno: 3,
  colno: 5,
  ...extra,
})

/** An error event whose only exception has `frames` (oldest first, as Sentry sends them). */
export const errorEvent = (frames, extra = {}) => ({
  event_id: 'e'.repeat(32),
  level: 'error',
  timestamp: Date.now() / 1000,
  exception: { values: [{ type: 'Error', value: '華容道測試錯誤（第 3 步）', stacktrace: { frames } }] },
  ...extra,
})

/** Serialises items into a Sentry envelope body. */
export function envelope(header, items) {
  const parts = [JSON.stringify(header)]
  for (const [itemHeader, body] of items) {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))
    parts.push(JSON.stringify({ ...itemHeader, length: buf.length }), buf)
  }
  return Buffer.concat(parts.flatMap((p, i) => [i ? Buffer.from('\n') : Buffer.alloc(0), Buffer.isBuffer(p) ? p : Buffer.from(p)]))
}
