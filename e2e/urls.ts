export const MOCK_SENTRY_UI = 'http://localhost:5173'
/** mock-sentry 的 Express 埠號；3001 被其他程式佔用時可用 E2E_MOCK_SENTRY_PORT 改掉。 */
export const MOCK_SENTRY_PORT = Number(process.env.E2E_MOCK_SENTRY_PORT) || 3001
export const MOCK_SENTRY_API = `http://localhost:${MOCK_SENTRY_PORT}`
export const HUARONGDAO = 'http://localhost:5174'
export const STOREFRONT = 'http://localhost:5175'
export const SESSION_VIEWER = 'http://localhost:5176'
