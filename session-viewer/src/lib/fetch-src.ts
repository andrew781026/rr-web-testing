/** 讀取 ?src= 指向的 session.json 的結果：成功時是原始文字，失敗時是中文錯誤訊息 */
export type FetchResult = { ok: true; text: string } | { ok: false; error: string }

/**
 * 回應看起來是 SPA fallback 的 index.html（Vite dev/preview 與 nginx 的 try_files 對不存在的路徑回 200 + HTML）。
 * session.json 一定以 `{` 開頭，所以 content-type 是 text/html、或內容以 `<!doctype`／`<html` 開頭就當作找不到檔案。
 */
export function looksLikeHtml(contentType: string | null, body: string): boolean {
  if (contentType && /^\s*text\/html\b/i.test(contentType)) return true
  const head = body.trimStart().slice(0, 15).toLowerCase()
  return head.startsWith('<!doctype') || head.startsWith('<html')
}

/** `label` 是使用者在 src 給的路徑，放進錯誤訊息方便確認（畫面以文字顯示，不當 HTML） */
export async function fetchSessionText(url: URL, label: string, fetchFn: typeof fetch = fetch): Promise<FetchResult> {
  let res: Response
  try {
    res = await fetchFn(url, { credentials: 'same-origin' })
  } catch {
    return { ok: false, error: `無法連線，讀取 ${label} 失敗，請確認網路後重新整理。` }
  }
  if (res.status === 404 || res.status === 410) return { ok: false, error: `找不到檔案：${label}` }
  if (!res.ok) return { ok: false, error: `讀取 ${label} 失敗（HTTP ${res.status}）。` }
  let text: string
  try {
    text = await res.text()
  } catch {
    return { ok: false, error: `無法連線，讀取 ${label} 失敗，請確認網路後重新整理。` }
  }
  if (looksLikeHtml(res.headers.get('content-type'), text)) return { ok: false, error: `找不到檔案：${label}` }
  return { ok: true, text }
}
