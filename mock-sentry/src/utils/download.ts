/** Saves `data` as a pretty-printed JSON file in the browser. */
export function downloadJson(name: string, data: unknown) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `mock-sentry-${name}-${stamp}.json`
  a.click()
  URL.revokeObjectURL(url)
}
