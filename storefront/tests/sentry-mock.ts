import { vi } from 'vitest'

/** 取代 src/sentry.ts：記下 record()／captureMessage 的呼叫，不真的初始化 SDK。 */
export const sentryMock = {
  record: vi.fn(),
  Sentry: { captureMessage: vi.fn() },
}
