#!/usr/bin/env node
// 把 Claude Code 的 session 紀錄（主對話 + subagent）匯出成去識別化的 Markdown，
// 另寫一份 session.json 給 session-viewer（Session 紀錄檢視器）開啟（格式由 ./session-json.mjs 產生）。
// 用法：node docs/sessions/export-session.mjs [sessionId|--latest] [--out docs/sessions] [--title <slug>]
// 不需要任何 npm 套件（Node >= 18）。說明見 docs/sessions/README.md。

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { buildSessionJson, deepMap } from './session-json.mjs'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '../..')
const MAX_RESULT = 2000

// ---------- 參數 ----------
function parseArgs(argv) {
  const opts = { session: null, out: path.join(repoRoot, 'docs/sessions'), title: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--latest') opts.session = null
    else if (a === '--out') opts.out = path.resolve(argv[++i])
    else if (a === '--title') opts.title = argv[++i]
    else if (a === '-h' || a === '--help') {
      console.log('用法：node docs/sessions/export-session.mjs [sessionId|--latest] [--out docs/sessions] [--title <slug>]')
      process.exit(0)
    } else if (a.startsWith('--')) throw new Error(`不認識的參數：${a}`)
    else opts.session = a
  }
  return opts
}

// Claude Code 以「把路徑中非英數字元換成 -」命名專案資料夾
const claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')
const projectDir = path.join(claudeDir, 'projects', repoRoot.replace(/[^a-zA-Z0-9]/g, '-'))

function findSession(id) {
  if (!fs.existsSync(projectDir)) throw new Error(`找不到專案的 session 資料夾：${projectDir}`)
  const files = fs.readdirSync(projectDir).filter((f) => f.endsWith('.jsonl'))
  if (!id) {
    const latest = files
      .map((f) => ({ f, t: fs.statSync(path.join(projectDir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t)[0]
    if (!latest) throw new Error('這個專案還沒有任何 session')
    return latest.f.replace(/\.jsonl$/, '')
  }
  const hit = files.filter((f) => f.startsWith(id))
  if (hit.length !== 1) throw new Error(hit.length ? `${id} 對應到多個 session` : `找不到 session ${id}`)
  return hit[0].replace(/\.jsonl$/, '')
}

function readJsonl(file) {
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      try { return JSON.parse(l) } catch { return null }
    })
    .filter(Boolean)
}

// ---------- 去識別化 ----------
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
let gitEmail = ''
try { gitEmail = execFileSync('git', ['config', 'user.email'], { cwd: repoRoot, encoding: 'utf8' }).trim() } catch {}
const home = os.homedir()
const KEEP_EMAILS = new Set(['noreply@anthropic.com', 'git@github.com'])

const RULES = [
  ['private-key', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END[A-Z ]*-----/g, '<redacted>'],
  ['github-token', /\bgh[pousr]_[A-Za-z0-9]{20,}/g, '<redacted>'],
  ['github-token', /\bgithub_pat_\w+/g, '<redacted>'],
  ['anthropic-key', /\bsk-ant-[\w-]+/g, '<redacted>'],
  ['api-key', /\bsk-[A-Za-z0-9]{20,}/g, '<redacted>'],
  ['slack-token', /\bxox[baprs]-[\w-]+/g, '<redacted>'],
  ['aws-key', /\bAKIA[0-9A-Z]{16}\b/g, '<redacted>'],
  ['bearer', /\bBearer\s+(?!<redacted>)\S+/g, 'Bearer <redacted>'],
  ['env-secret', /\b([A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|API_KEY|OAUTH)[A-Z0-9_]*)(\s*[=:]\s*)(?!<redacted>|\$)([^\s`'"]+)/g, '$1$2<redacted>'],
  ...(gitEmail ? [['email', new RegExp(escapeRe(gitEmail), 'gi'), '<email>']] : []),
  ['email', /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g, (m) => (KEEP_EMAILS.has(m.toLowerCase()) ? m : '<email>')],
  ['tmp-path', /(?:\/private)?\/tmp\/claude-[\w-]+(?:\/-[\w-]+)?(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?/g, '<tmp>'],
  ['home-path', new RegExp(escapeRe(home) + '(?![\\w.-])', 'g'), '~'],
  // ~/.claude/projects 底下的資料夾名稱（家目錄路徑換成 - 的形式）
  ['home-path', new RegExp(escapeRe(home.replace(/[^a-zA-Z0-9]/g, '-')) + '(?![a-zA-Z0-9])', 'g'), '~'],
]
const counts = {}

function redact(text) {
  let s = String(text)
  for (const [name, re, rep] of RULES) {
    s = s.replace(re, (...m) => {
      const out = typeof rep === 'function' ? rep(m[0]) : m[0].replace(new RegExp(re.source, re.flags.replace('g', '')), rep)
      if (out !== m[0]) counts[name] = (counts[name] || 0) + 1
      return out
    })
  }
  return s
}

// ---------- 文字處理 ----------
function stripReminders(s) {
  return String(s).replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim()
}

function fence(text, lang = '') {
  const runs = String(text).match(/`{3,}/g) || []
  const n = Math.max(3, ...runs.map((r) => r.length + 1))
  const f = '`'.repeat(n)
  return `${f}${lang}\n${text}\n${f}`
}

function truncate(s, max = MAX_RESULT) {
  s = String(s)
  if (s.length <= max) return s
  return `${s.slice(0, max)}\n…（已截斷，原長 ${s.length} 字元）`
}

function quote(s) {
  return String(s).split('\n').map((l) => `> ${l}`).join('\n')
}

function slugify(s, fallback = 'x') {
  const slug = String(s)
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
  return slug || fallback
}

function fmtTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function resultText(content) {
  if (content == null) return ''
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((b) => (b.type === 'text' ? b.text : b.type === 'image' ? '[圖片]' : `[${b.type}]`))
      .join('\n')
  }
  return JSON.stringify(content, null, 2)
}

function summarizeInput(name, input = {}) {
  const pick = (...keys) => keys.filter((k) => input[k] !== undefined && input[k] !== '')
  switch (name) {
    case 'Bash':
      return { title: input.description || '', body: fence(input.command || '', 'sh') }
    case 'Read':
      return { title: input.file_path + (input.offset ? ` (offset ${input.offset}, limit ${input.limit ?? '-'})` : ''), body: '' }
    case 'Write':
      return { title: input.file_path, body: fence(truncate(input.content || ''), '') }
    case 'Edit':
      return {
        title: input.file_path,
        body: `舊：\n${fence(truncate(input.old_string || '', 800))}\n新：\n${fence(truncate(input.new_string || '', 800))}`,
      }
    case 'Grep':
    case 'Glob':
      return { title: pick('pattern', 'path', 'glob').map((k) => `${k}=${input[k]}`).join(' '), body: '' }
    case 'Skill':
      return { title: input.skill + (input.args ? ` ${input.args}` : ''), body: '' }
    case 'ToolSearch':
      return { title: input.query, body: '' }
    default:
      return { title: '', body: fence(truncate(JSON.stringify(input, null, 2)), 'json') }
  }
}

// ---------- 讀取 session ----------
function loadAgents(sessionId) {
  const dir = path.join(projectDir, sessionId, 'subagents')
  const agents = new Map() // agentId -> info
  if (!fs.existsSync(dir)) return agents
  for (const f of fs.readdirSync(dir)) {
    const m = f.match(/^agent-(.+)\.jsonl$/)
    if (!m) continue
    const metaFile = path.join(dir, `agent-${m[1]}.meta.json`)
    let meta = {}
    try { meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')) } catch {}
    agents.set(m[1], { id: m[1], meta, file: path.join(dir, f), records: readJsonl(path.join(dir, f)) })
  }
  return agents
}

// ---------- 轉成 Markdown ----------
class Renderer {
  constructor(ctx, { isAgent, selfLinkPrefix }) {
    this.ctx = ctx
    this.isAgent = isAgent
    this.prefix = selfLinkPrefix // 從這份文件連到 agents/ 的相對路徑前綴
    this.out = []
  }

  agentLink(agentId) {
    const a = this.ctx.agents.get(agentId)
    if (!a?.num) return `agent \`${agentId.slice(0, 7)}\``
    return `[${a.num}. ${a.meta.description || a.id}](${this.prefix}${a.fileName})`
  }

  render(records) {
    // tool_use_id -> tool_result 區塊（與所在紀錄）
    const results = new Map()
    for (const r of records) {
      if (r.type !== 'user' || !Array.isArray(r.message?.content)) continue
      for (const b of r.message.content) if (b.type === 'tool_result') results.set(b.tool_use_id, { block: b, rec: r })
    }
    let first = this.isAgent
    for (const r of records) {
      if (r.type === 'user') this.renderUser(r, first && (first = false, true))
      else if (r.type === 'assistant') this.renderAssistant(r, results)
      else if (r.type === 'system' && r.subtype === 'local_command') {
        const t = stripReminders(String(r.content || '').replace(/<\/?local-command-std(out|err)>/g, ''))
        if (t) this.out.push(quote(`指令輸出：${t}`), '')
      } else if (r.type === 'summary' && r.summary) {
        this.out.push(`> （對話摘要：${r.summary}）`, '')
      }
    }
    return this.out.join('\n')
  }

  renderUser(r, isAgentPrompt) {
    const c = r.message?.content
    const origin = r.origin || {}
    if (r.isCompactSummary) {
      this.out.push('---', '', '<details><summary>（對話已壓縮，以下為摘要）</summary>', '', stripReminders(resultText(c)), '', '</details>', '')
      return
    }
    if (origin.kind === 'peer' && origin.handback) {
      const text = origin.handbackReportText || origin.body || ''
      this.out.push(`#### ← ${this.agentLink(origin.from)} 回報（SubagentHandback）`, '', quote(text), '')
      return
    }
    if (origin.kind === 'peer') {
      this.out.push(`#### ← ${this.agentLink(origin.from)} 傳來訊息`, '', quote(origin.body || stripReminders(resultText(c))), '')
      return
    }
    if (origin.kind === 'coordinator') {
      const text = stripReminders(resultText(c)).replace(/^The coordinator sent a message while you were working:\n/, '')
      this.out.push('#### ← 主 agent 傳來訊息（SendMessage）', '', quote(text), '')
      return
    }
    if (origin.kind === 'task-notification') {
      const s = typeof c === 'string' ? c : resultText(c)
      const summary = s.match(/<summary>([\s\S]*?)<\/summary>/)?.[1]
      const status = s.match(/<status>([\s\S]*?)<\/status>/)?.[1]
      this.out.push(`*（背景工作通知：${summary || '工作結束'}${status ? `，${status}` : ''}）*`, '')
      return
    }
    if (typeof c === 'string') {
      if (r.isMeta) return // skill 內容、指令說明等系統訊息
      const cmd = c.match(/<command-name>([\s\S]*?)<\/command-name>/)
      if (cmd) {
        const args = c.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1]?.trim()
        this.out.push(`**使用者執行指令** \`${cmd[1].trim()}${args ? ` ${args}` : ''}\``, '')
        return
      }
      if (/^<local-command-(stdout|stderr|caveat)>/.test(c.trim())) {
        const t = stripReminders(c.replace(/<\/?local-command-[a-z]+>/g, ''))
        if (t && !/^Caveat:/.test(t)) this.out.push(quote(`指令輸出：${t}`), '')
        return
      }
      const text = stripReminders(c)
      if (!text) return
      if (isAgentPrompt) this.out.push('## 任務（主 agent 交辦的 prompt）', '', text, '')
      else this.out.push(`## 使用者 <sub>${fmtTime(r.timestamp)}</sub>`, '', text, '')
      return
    }
    if (Array.isArray(c)) {
      for (const b of c) {
        if (b.type === 'text' && !r.isMeta) {
          const t = stripReminders(b.text)
          if (t) this.out.push(/^\[Request interrupted/.test(t) ? `*（${t.replace(/^\[|\]$/g, '')}）*` : t, '')
        } else if (b.type === 'image' && !r.isMeta) this.out.push('*（使用者附上圖片）*', '')
      }
    }
  }

  renderAssistant(r, results) {
    for (const b of r.message?.content || []) {
      if (b.type === 'text') {
        const t = stripReminders(b.text)
        if (t) this.out.push(`**Claude：**`, '', t, '')
      } else if (b.type === 'tool_use') this.renderToolUse(b, results.get(b.id))
      // thinking / redacted_thinking 不輸出
    }
  }

  renderToolUse(b, res) {
    const input = b.input || {}
    const resText = res ? stripReminders(resultText(res.block.content)) : null
    const isErr = res?.block.is_error

    if (b.name === 'Agent' || b.name === 'Task') {
      const agent = [...this.ctx.agents.values()].find((a) => a.meta.toolUseId === b.id) ||
        this.ctx.agents.get(res?.rec?.toolUseResult?.agentId)
      const link = agent ? this.agentLink(agent.id) : `「${input.description || 'subagent'}」（找不到 subagent 紀錄）`
      if (agent?.num) this.out.push(`<a id="agent-${agent.num}"></a>`, '')
      this.out.push(
        `#### → 交辦 subagent：${link}`,
        '',
        `類型 \`${input.subagent_type || 'general-purpose'}\`${input.model ? `、模型 \`${input.model}\`` : ''}${res?.rec?.toolUseResult?.isAsync || input.run_in_background ? '、背景執行' : ''}`,
        '',
        '<details><summary>交辦的 prompt</summary>',
        '',
        fence(input.prompt || ''),
        '',
        '</details>',
        '',
      )
      if (resText && !res.rec?.toolUseResult?.isAsync && !/^Async agent launched/.test(resText)) {
        this.out.push(`#### ← ${link} 回報`, '', quote(resText), '')
      }
      return
    }
    if (b.name === 'SendMessage') {
      const to = input.to || input.recipient || ''
      this.out.push(
        `#### → SendMessage 給 ${this.ctx.agents.has(to) ? this.agentLink(to) : `\`${to}\``}${input.summary ? `：${input.summary}` : ''}`,
        '',
        quote(typeof input.message === 'string' ? input.message : JSON.stringify(input.message, null, 2)),
        '',
      )
      return
    }
    if (b.name === 'SubagentHandback') {
      this.out.push('#### ← 回報給主 agent（SubagentHandback）', '', quote(input.message || ''), '')
      return
    }

    const { title, body } = summarizeInput(b.name, input)
    const head = `<details><summary><code>${b.name}</code>${title ? ` — ${escapeHtml(title)}` : ''}${isErr ? '（錯誤）' : ''}</summary>`
    this.out.push(head, '')
    if (body) this.out.push(body, '')
    if (resText != null) this.out.push(isErr ? '結果（錯誤）：' : '結果：', '', fence(truncate(resText) || '（無輸出）'), '')
    else this.out.push('*（沒有結果紀錄）*', '')
    this.out.push('</details>', '')
  }
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, ' ')
}

// ---------- 主程式 ----------
function main() {
  const opts = parseArgs(process.argv.slice(2))
  const sessionId = findSession(opts.session)
  const records = readJsonl(path.join(projectDir, `${sessionId}.jsonl`))
  const agents = loadAgents(sessionId)

  // 依 Agent 呼叫在對話中出現的順序編號（含 subagent 再開的 subagent）
  let num = 0
  const order = []
  const numberFrom = (recs) => {
    for (const r of recs) {
      if (r.type !== 'assistant') continue
      for (const b of r.message?.content || []) {
        if (b.type !== 'tool_use' || !['Agent', 'Task'].includes(b.name)) continue
        const a = [...agents.values()].find((x) => x.meta.toolUseId === b.id)
        if (a && !a.num) {
          a.num = ++num
          order.push(a)
          numberFrom(a.records)
        }
      }
    }
  }
  numberFrom(records)
  for (const a of agents.values()) if (!a.num) { a.num = ++num; order.push(a) } // 找不到呼叫點的
  for (const a of order) a.fileName = `${a.num}-${slugify(redact(a.meta.description || a.meta.agentType || a.id), a.id)}.md`

  const firstTs = records.find((r) => r.timestamp)?.timestamp
  const d = firstTs ? new Date(firstTs) : new Date()
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const slug = opts.title ? slugify(opts.title) : sessionId.slice(0, 8)
  const outDir = path.join(opts.out, `${date}-${slug}`)
  fs.mkdirSync(path.join(outDir, 'agents'), { recursive: true })

  const info = records.find((r) => r.version)
  const aiTitle = [...records].reverse().find((r) => r.type === 'ai-title')?.aiTitle
  const derived = records.find((r) => r.type === 'derived-from')?.sessions || []
  const ctx = { agents }
  const written = []

  const header = [
    `# ${opts.title || aiTitle || `Session ${sessionId.slice(0, 8)}`}`,
    '',
    `- Session：\`${sessionId}\``,
    `- 時間：${fmtTime(firstTs)} – ${fmtTime([...records].reverse().find((r) => r.timestamp)?.timestamp)}`,
    info ? `- Claude Code ${info.version}，分支 \`${info.gitBranch || '-'}\`` : null,
    ...derived.map((s) => `- 接續自 session \`${s.id}\`（${s.via === 'clear' ? '/clear' : s.via}）`),
    order.length ? `- Subagent：${order.length} 個（見下方各交辦處，或 [agents/](agents/)）` : null,
    '',
    '> 由 `docs/sessions/export-session.mjs` 自動匯出並去識別化；思考過程（thinking）與系統提醒已略去，工具結果超過 2000 字元會截斷。',
    '',
  ].filter((l) => l !== null)

  const main = header.join('\n') + '\n' + new Renderer(ctx, { isAgent: false, selfLinkPrefix: 'agents/' }).render(records)
  const mainFile = path.join(outDir, 'README.md')
  fs.writeFileSync(mainFile, redact(main))
  written.push(mainFile)

  for (const a of order) {
    const m = a.meta
    const first = a.records.find((r) => r.timestamp)?.timestamp
    const last = [...a.records].reverse().find((r) => r.timestamp)?.timestamp
    const head = [
      `# ${a.num}. ${m.description || a.id}`,
      '',
      `[← 回主對話](../README.md#agent-${a.num})`,
      '',
      `- Agent ID：\`${a.id}\``,
      `- 類型：\`${m.agentType || '-'}\`${m.model ? `，模型 \`${m.model}\`` : ''}${m.spawnDepth > 1 ? `，第 ${m.spawnDepth} 層` : ''}`,
      `- 時間：${fmtTime(first)} – ${fmtTime(last)}${m.finished === false || m.finished === undefined ? '（匯出時可能仍在執行）' : ''}`,
      '',
    ].join('\n')
    const body = new Renderer(ctx, { isAgent: true, selfLinkPrefix: '' }).render(a.records)
    const file = path.join(outDir, 'agents', a.fileName)
    fs.writeFileSync(file, redact(head + '\n' + body))
    written.push(file)
  }
  if (!order.length) fs.rmdirSync(path.join(outDir, 'agents'))

  // 提示：這個 session 之後有被 /clear 接續的 session
  const later = fs
    .readdirSync(projectDir)
    .filter((f) => f.endsWith('.jsonl') && !f.startsWith(sessionId))
    .filter((f) => {
      const line = fs.readFileSync(path.join(projectDir, f), 'utf8').split('\n').find((l) => l.includes('"type":"derived-from"'))
      return line ? line.includes(`"id":"${sessionId}"`) : false
    })

  // session.json（給 session-viewer）：前後 session 若已匯出在同一個 --out 底下，附上相對路徑
  const exported = (id) => {
    for (const dir of fs.readdirSync(opts.out, { withFileTypes: true })) {
      if (!dir.isDirectory() || dir.name === path.basename(outDir)) continue
      try {
        const j = JSON.parse(fs.readFileSync(path.join(opts.out, dir.name, 'session.json'), 'utf8'))
        if (j.id && id.startsWith(j.id)) return { title: j.title, src: `../${dir.name}/session.json` }
      } catch {}
    }
    return {}
  }
  const ref = (id) => ({ id: id.slice(0, 8), title: `Session ${id.slice(0, 8)}`, ...exported(id) })
  const savedCounts = { ...counts } // 去識別化次數只算 Markdown 的，避免重複計算
  const json = deepMap(
    buildSessionJson({
      sessionId,
      records,
      agents: order,
      title: opts.title || aiTitle,
      prev: derived[0]?.id ? ref(derived[0].id) : undefined,
      next: later[0] ? ref(later[0].replace('.jsonl', '')) : undefined,
    }),
    redact,
  )
  for (const k of Object.keys(counts)) {
    if (savedCounts[k]) counts[k] = savedCounts[k]
    else delete counts[k]
  }
  const jsonFile = path.join(outDir, 'session.json')
  fs.writeFileSync(jsonFile, JSON.stringify(json, null, 2) + '\n')
  written.push(jsonFile)

  const rel = (p) => path.relative(process.cwd(), p) || '.'
  console.log(`已匯出 session ${sessionId}：`)
  for (const f of written) console.log(`  ${rel(f)}`)
  console.log('\n去識別化次數：')
  const names = Object.keys(counts)
  if (!names.length) console.log('  （無）')
  for (const n of names) console.log(`  ${n}: ${counts[n]}`)
  if (later.length) console.log(`\n提示：${later.map((f) => f.replace('.jsonl', '')).join('、')} 是這個 session /clear 之後接續的對話。`)
  console.log('\n提交前請先檢查輸出內容（個人資訊、伺服器 IP／網域、.env 內容等），清單見 docs/sessions/README.md。')
}

main()
