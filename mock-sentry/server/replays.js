import { inflateSync } from 'node:zlib'
import { toIso } from './envelope.js'

/**
 * Decode a `replay_recording` item body:
 *   {"segment_id":N}\n<rrweb events as JSON array, either plain or zlib-compressed>
 * (see @sentry/replay prepareRecordingData + its fflate compression worker).
 */
export function decodeRecording(body) {
  const newline = body.indexOf(0x0a)
  const header = JSON.parse(body.subarray(0, newline).toString('utf8'))
  const data = body.subarray(newline + 1)
  let text
  if (data[0] === 0x5b /* '[' */) {
    text = data.toString('utf8')
  } else {
    text = inflateSync(data).toString('utf8')
  }
  return { segmentId: header.segment_id ?? 0, events: JSON.parse(text) }
}

/**
 * Accumulates replay segments into one rrweb recording per replay id.
 * Segments can arrive out of order, so they're kept by id and joined on read.
 */
export function createReplay(projectId, replayEvent) {
  return {
    id: replayEvent.replay_id,
    projectId,
    startedAt: toIso(replayEvent.replay_start_timestamp) ?? new Date().toISOString(),
    updatedAt: toIso(replayEvent.timestamp) ?? new Date().toISOString(),
    urls: [],
    errorIds: [],
    segments: new Map(),
  }
}

export function applyReplayEvent(replay, replayEvent) {
  replay.updatedAt = toIso(replayEvent.timestamp) ?? replay.updatedAt
  for (const url of replayEvent.urls ?? []) if (!replay.urls.includes(url)) replay.urls.push(url)
  for (const id of replayEvent.error_ids ?? []) if (!replay.errorIds.includes(id)) replay.errorIds.push(id)
}

/** Sentry's own custom events (e.g. performanceSpan) use seconds; rrweb uses milliseconds. */
function toMs(timestamp) {
  return timestamp < 1e11 ? timestamp * 1000 : timestamp
}

export function replayEvents(replay) {
  return [...replay.segments.entries()]
    .sort(([a], [b]) => a - b)
    .flatMap(([, events]) => events)
    .map((e) => ({ ...e, timestamp: toMs(e.timestamp) }))
    .sort((a, b) => a.timestamp - b.timestamp)
}

export function summarizeReplay(replay) {
  const events = replayEvents(replay)
  const start = events[0]?.timestamp
  const end = events.at(-1)?.timestamp
  return {
    id: replay.id,
    projectId: replay.projectId,
    startedAt: replay.startedAt,
    updatedAt: replay.updatedAt,
    durationMs: start != null && end != null ? end - start : 0,
    segmentCount: replay.segments.size,
    eventCount: events.length,
    urls: replay.urls,
    errorIds: replay.errorIds,
  }
}
