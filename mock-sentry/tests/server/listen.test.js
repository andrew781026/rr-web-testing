import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const entry = fileURLToPath(new URL('../../server/index.js', import.meta.url))

/** Runs server/index.js on `port` and resolves with its exit code and output (or kills it after `ms`). */
function run(port, ms = 8000) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [entry], {
      env: { ...process.env, PORT: String(port), MOCK_SENTRY_PERSIST: '0', MOCK_SENTRY_SOURCEMAPS: '0' },
    })
    let output = ''
    child.stdout.on('data', (d) => (output += d))
    child.stderr.on('data', (d) => (output += d))
    const timer = setTimeout(() => child.kill('SIGTERM'), ms)
    child.on('exit', (code, signal) => {
      clearTimeout(timer)
      resolve({ code, signal, output })
    })
  })
}

let blocker
afterEach(async () => {
  await new Promise((resolve) => (blocker ? blocker.close(() => resolve()) : resolve()))
  blocker = undefined
})

describe('server/index.js', () => {
  it('exits with code 1 when the port is already in use, instead of claiming to listen', async () => {
    blocker = createServer()
    await new Promise((resolve) => blocker.listen(0, resolve))
    const { port } = blocker.address()

    const { code, signal, output } = await run(port)

    expect(signal).toBeNull()
    expect(code).toBe(1)
    expect(output).toContain(`cannot listen on port ${port}`)
    expect(output).not.toContain('server listening')
  })

  it('keeps running and reports the port when it is free', async () => {
    const probe = createServer()
    await new Promise((resolve) => probe.listen(0, resolve))
    const { port } = probe.address()
    await new Promise((resolve) => probe.close(resolve))

    const { code, signal, output } = await run(port, 2500)

    expect(output).toContain(`server listening on http://localhost:${port}`)
    // still alive until the test stops it; SIGTERM makes it flush and exit 0
    expect(signal === 'SIGTERM' || code === 0).toBe(true)
  })
})
