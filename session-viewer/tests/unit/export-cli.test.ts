// 實際執行 docs/sessions/export-session.mjs（以暫存的 CLAUDE_CONFIG_DIR 與合成紀錄），
// 確認寫出的 session.json 與 Markdown 都經過去識別化。
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const repoRoot = resolve(fileURLToPath(new URL('../../..', import.meta.url)))
const script = join(repoRoot, 'docs/sessions/export-session.mjs')
const SID = '11111111-2222-3333-4444-555555555555'
// 合成的機密值（不是真的）；組字串避免原字出現在原始碼的搜尋結果裡
const TOKEN = 'ghp_' + 'A'.repeat(36)
const EMAIL = 'someone' + '@' + 'example.org'
const HOME_PATH = `${homedir()}/projects/demo/secret.txt`

let cfg = ''
let out = ''
let json = ''
let md = ''

beforeAll(() => {
  cfg = mkdtempSync(join(tmpdir(), 'sv-export-cfg-'))
  out = mkdtempSync(join(tmpdir(), 'sv-export-out-'))
  const project = join(cfg, 'projects', repoRoot.replace(/[^a-zA-Z0-9]/g, '-'))
  mkdirSync(project, { recursive: true })
  const lines = [
    { type: 'user', timestamp: '2026-12-20T02:00:00Z', version: '2.4.1', gitBranch: 'main', message: { role: 'user', content: `請寄信給 ${EMAIL}，路徑 ${HOME_PATH}` } },
    { type: 'assistant', timestamp: '2026-12-20T02:01:00Z', message: { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: `GH_TOKEN=${TOKEN} gh pr list`, description: '列出 PR' } }] } },
    { type: 'user', timestamp: '2026-12-20T02:01:30Z', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: `token ${TOKEN} by ${EMAIL}` }] } },
    { type: 'assistant', timestamp: '2026-12-20T02:02:00Z', message: { role: 'assistant', content: [{ type: 'text', text: `完成，檔案在 ${HOME_PATH}` }] } },
  ]
  writeFileSync(join(project, `${SID}.jsonl`), lines.map((l) => JSON.stringify(l)).join('\n'))
  execFileSync('node', [script, SID.slice(0, 8), '--out', out, '--title', 'redact'], { env: { ...process.env, CLAUDE_CONFIG_DIR: cfg }, stdio: 'pipe' })
  const dir = join(out, readdirSync(out)[0])
  json = readFileSync(join(dir, 'session.json'), 'utf8')
  md = readFileSync(join(dir, 'README.md'), 'utf8')
})
afterAll(() => {
  rmSync(cfg, { recursive: true, force: true })
  rmSync(out, { recursive: true, force: true })
})

describe('export-session.mjs 的去識別化', () => {
  test('session.json 不含 token、email、家目錄路徑', () => {
    expect(json).not.toContain(TOKEN)
    expect(json).not.toContain(EMAIL)
    expect(json).not.toContain(homedir())
    expect(json).toContain('<redacted>')
    expect(json).toContain('<email>')
    expect(json).toContain('~/projects/demo/secret.txt')
  })
  test('session.json 仍是檢視器的格式', () => {
    const data = JSON.parse(json)
    expect(data).toMatchObject({ format: 'claude-session', version: 1, title: 'redact' })
    expect(data.turns).toHaveLength(1)
  })
  test('Markdown 也同樣去識別化', () => {
    expect(md).not.toContain(TOKEN)
    expect(md).not.toContain(EMAIL)
    expect(md).toContain('<email>')
  })
})
