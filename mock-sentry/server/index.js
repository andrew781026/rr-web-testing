import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { createStorage } from './storage.js'

const PORT = Number(process.env.PORT) || 3001

const storage = createStorage({
  dir: process.env.MOCK_SENTRY_DATA_DIR || fileURLToPath(new URL('../.data', import.meta.url)),
  enabled: !['0', 'false', 'off'].includes(String(process.env.MOCK_SENTRY_PERSIST ?? '').toLowerCase()),
})
const { app, restored } = createApp({ storage })

/** Persist on shutdown, including `node --watch` restarts. */
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    storage.flush()
    process.exit(0)
  })
}

// Express 5 hands listen errors (e.g. EADDRINUSE) to this callback instead of throwing; exit so a
// busy port fails loudly (e2e would otherwise proxy to whatever else is listening there).
app.listen(PORT, (error) => {
  if (error) {
    console.error(`[mock-sentry] cannot listen on port ${PORT}: ${error.message}`)
    process.exit(1)
  }
  console.log(`mock-sentry server listening on http://localhost:${PORT}`)
  console.log(
    storage.enabled
      ? `[mock-sentry] data is saved to ${storage.file}` +
          (restored ? ` (restored ${restored.events} events, ${restored.logs} logs, ${restored.replays} replays)` : '')
      : '[mock-sentry] persistence is off (MOCK_SENTRY_PERSIST=0): data lives in memory only',
  )
})
