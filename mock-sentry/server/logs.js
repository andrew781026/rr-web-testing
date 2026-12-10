import { randomUUID } from 'node:crypto'

/** Sentry log levels, least to most severe. */
export const LOG_LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal']

/** Log attributes arrive as `{ value, type }`; keep just the values. */
function flattenAttributes(attributes = {}) {
  return Object.fromEntries(
    Object.entries(attributes).map(([key, attr]) => [
      key,
      attr && typeof attr === 'object' && 'value' in attr ? attr.value : attr,
    ]),
  )
}

/**
 * Convert a `log` envelope item (`{ version: 2, items: [...] }`, sent by `Sentry.logger.*`)
 * into stored logs, newest first.
 */
export function toStoredLogs(projectId, payload) {
  const receivedAt = new Date().toISOString()
  const items = payload?.items ?? []
  return items
    .map((log) => {
      const attributes = flattenAttributes(log.attributes)
      const seconds = typeof log.timestamp === 'number' ? log.timestamp : Date.now() / 1000
      return {
        id: randomUUID().replaceAll('-', ''),
        projectId,
        timestamp: new Date(seconds * 1000).toISOString(),
        level: LOG_LEVELS.includes(log.level) ? log.level : 'info',
        message: String(log.body ?? ''),
        traceId: log.trace_id ?? null,
        environment: attributes['sentry.environment'] ?? null,
        replayId: attributes['sentry.replay_id'] ?? null,
        attributes,
        receivedAt,
      }
    })
    .reverse()
}
