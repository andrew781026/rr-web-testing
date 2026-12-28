// 把 Claude Code 的原始紀錄（主對話與 subagent 的 JSONL 記錄）轉成 session 檢視器（session-viewer/）讀的 JSON。
// export-session.mjs 會呼叫這裡的 buildSessionJson，把結果寫成匯出資料夾裡的 session.json。
// 這個模組是純函式、不讀檔，session-viewer 的 Vitest 直接 import 它，確保匯出與檢視器的格式同步。
// 格式定義：session-viewer/src/types.ts；說明：docs/sessions/README.md。

export const FORMAT = 'claude-session'
export const VERSION = 1
export const MAX_RESULT = 2000

const pad = (n) => String(n).padStart(2, '0')
/** ISO 時間 → 當地 "HH:MM"；沒有時間時回傳 '' */
export function hhmm(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export function ymd(ts) {
  const d = ts ? new Date(ts) : new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function stripReminders(s) {
  return String(s).replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim()
}

/** 超過 max 字元時截斷，並加上與 Markdown 匯出相同的提示（檢視器據此顯示「已截斷」） */
export function truncate(s, max = MAX_RESULT) {
  s = String(s)
  if (s.length <= max) return s
  return `${s.slice(0, max)}\n…（已截斷，原長 ${s.length} 字元）`
}

export function resultText(content) {
  if (content == null) return ''
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content.map((b) => (b.type === 'text' ? b.text : b.type === 'image' ? '[圖片]' : `[${b.type}]`)).join('\n')
  }
  return JSON.stringify(content, null, 2)
}

const firstLine = (s, max = 60) => {
  const line = String(s).split('\n').find((l) => l.trim()) || ''
  const chars = [...line.trim()]
  return chars.length > max ? chars.slice(0, max).join('') + '…' : chars.join('')
}

const lines = (s) => (s ? String(s).split('\n').length : 0)

function toolItem(b, res) {
  const input = b.input || {}
  const out = res ? stripReminders(resultText(res.block.content)) : undefined
  const tool = { kind: 'tool', name: b.name, title: '' }
  switch (b.name) {
    case 'Bash':
      tool.title = input.description || firstLine(input.command || '', 80)
      tool.command = input.command || ''
      break
    case 'Read':
      tool.title = input.file_path || ''
      if (out !== undefined) tool.readLines = lines(out)
      break
    case 'Write':
      tool.title = input.file_path || ''
      tool.newFileLines = lines(input.content || '')
      break
    case 'Edit': {
      tool.title = input.file_path || ''
      const minus = String(input.old_string ?? '').split('\n').map((l) => `- ${l}`)
      const plus = String(input.new_string ?? '').split('\n').map((l) => `+ ${l}`)
      tool.diff = truncate([...minus, ...plus].join('\n'), MAX_RESULT)
      break
    }
    case 'Grep':
    case 'Glob':
      tool.title = ['pattern', 'path', 'glob'].filter((k) => input[k]).map((k) => `${k}=${input[k]}`).join(' ')
      break
    case 'Skill':
      tool.title = (input.skill || '') + (input.args ? ` ${input.args}` : '')
      break
    case 'ToolSearch':
      tool.title = input.query || ''
      break
    default:
      tool.title = input.description || input.file_path || input.url || ''
      tool.command = truncate(JSON.stringify(input, null, 2))
  }
  // Bash／Read／Grep 等的輸出保留；Write／Edit 的結果只是一句確認，不保留
  if (out !== undefined && !['Write', 'Edit'].includes(b.name)) tool.output = truncate(out)
  if (res?.block.is_error) {
    tool.error = true
    if (out !== undefined) tool.output = truncate(out)
  }
  return tool
}

/** 依 tool_use id 找出對應的 tool_result */
function resultsOf(records) {
  const results = new Map()
  for (const r of records) {
    if (r.type !== 'user' || !Array.isArray(r.message?.content)) continue
    for (const b of r.message.content) if (b.type === 'tool_result') results.set(b.tool_use_id, { block: b, rec: r })
  }
  return results
}

const timestamps = (records) => records.map((r) => r.timestamp).filter(Boolean)

/**
 * @param {object} p
 * @param {string} p.sessionId
 * @param {object[]} p.records 主對話的 JSONL 記錄
 * @param {{id:string,num:number,meta:object,records:object[]}[]} p.agents 依交辦順序編號的 subagent
 * @param {string} [p.title]
 * @param {{id:string,title:string,src?:string}} [p.prev]
 * @param {{id:string,title:string,src?:string}} [p.next]
 * @param {Date} [p.now]
 */
export function buildSessionJson({ sessionId, records, agents, title, prev, next, now = new Date() }) {
  const results = resultsOf(records)
  const byId = new Map(agents.map((a) => [a.id, a]))
  const byToolUse = new Map(agents.filter((a) => a.meta?.toolUseId).map((a) => [a.meta.toolUseId, a]))

  /** num -> 卡片的 thread 與狀態資訊 */
  const state = new Map(
    agents.map((a) => [a.num, { thread: [], stopped: false, reported: false, background: false, model: '', role: '', title: '' }]),
  )
  const turns = []
  const pending = [] // 第一個使用者要求之前的項目
  let cur = null
  const push = (item) => (cur ? cur.items : pending).push(item)

  for (const r of records) {
    const time = hhmm(r.timestamp)
    if (r.type === 'user') {
      const c = r.message?.content
      const origin = r.origin || {}
      if (r.isCompactSummary) {
        push({ kind: 'system', text: '對話已壓縮（以下接續摘要後的對話）' })
        continue
      }
      if (origin.kind === 'peer') {
        const a = byId.get(origin.from)
        const text = origin.handback ? origin.handbackReportText || origin.body || '' : origin.body || stripReminders(resultText(c))
        if (a) {
          const st = state.get(a.num)
          if (origin.handback) {
            st.reported = true
            st.thread.push({ kind: 'report', time, text })
            push({ kind: 'marker', icon: 'done', time, agent: a.num, suffix: ` 回報完成：${firstLine(text, 40)}` })
          } else {
            st.thread.push({ kind: 'message', time, quote: '傳給主 agent', text })
            push({ kind: 'marker', icon: 'send', time, agent: a.num, suffix: ` 傳來訊息：${firstLine(text, 40)}` })
          }
        } else {
          push({ kind: 'system', text: `${origin.handback ? '回報' : '訊息'}（找不到 agent ${String(origin.from || '').slice(0, 8)}）：${firstLine(text, 80)}` })
        }
        continue
      }
      if (origin.kind === 'task-notification') {
        const s = typeof c === 'string' ? c : resultText(c)
        const summary = s.match(/<summary>([\s\S]*?)<\/summary>/)?.[1]?.trim()
        push({ kind: 'notify', time, text: `背景工作通知 · ${summary || '工作結束'}` })
        continue
      }
      if (origin.kind === 'coordinator') continue
      if (typeof c === 'string') {
        if (r.isMeta) continue
        const cmd = c.match(/<command-name>([\s\S]*?)<\/command-name>/)
        if (cmd) {
          const args = c.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1]?.trim()
          push({ kind: 'marker', icon: 'clear', time, prefix: '使用者執行指令 ', command: `${cmd[1].trim()}${args ? ` ${args}` : ''}` })
          continue
        }
        if (/^<local-command-(stdout|stderr|caveat)>/.test(c.trim())) {
          const t = stripReminders(c.replace(/<\/?local-command-[a-z]+>/g, ''))
          if (t && !/^Caveat:/.test(t)) push({ kind: 'system', text: `指令輸出：${firstLine(t, 120)}` })
          continue
        }
        const text = stripReminders(c)
        if (text) startTurn(text, time)
        continue
      }
      if (Array.isArray(c) && !r.isMeta) {
        const texts = []
        for (const b of c) {
          if (b.type === 'text') {
            const t = stripReminders(b.text)
            if (!t) continue
            if (/^\[Request interrupted/.test(t)) {
              push({ kind: 'marker', icon: 'interrupt', time, prefix: '使用者中斷了這次操作' })
              if (cur) cur.interrupted = true
            } else texts.push(t)
          } else if (b.type === 'image') texts.push('（附上圖片）')
        }
        if (texts.length) startTurn(texts.join('\n\n'), time)
      }
    } else if (r.type === 'assistant') {
      for (const b of r.message?.content || []) {
        if (b.type === 'text') {
          const t = stripReminders(b.text)
          if (t) push({ kind: 'assistant', time, text: t })
        } else if (b.type === 'tool_use') assistantTool(b, time)
      }
    } else if (r.type === 'system' && r.subtype === 'local_command') {
      const t = stripReminders(String(r.content || '').replace(/<\/?local-command-std(out|err)>/g, ''))
      if (t) push({ kind: 'system', text: `指令輸出：${firstLine(t, 120)}` })
    } else if (r.type === 'summary' && r.summary) {
      push({ kind: 'system', text: `對話摘要：${r.summary}` })
    }
  }

  function startTurn(text, time) {
    cur = { n: turns.length + 1, time, status: 'done', request: text, result: '', items: [], agentNums: [] }
    if (!turns.length) cur.items.push(...pending.splice(0))
    cur.items.push({ kind: 'user', time, text })
    turns.push(cur)
  }

  function assistantTool(b, time) {
    const input = b.input || {}
    const res = results.get(b.id)
    if (b.name === 'Agent' || b.name === 'Task') {
      const a = byToolUse.get(b.id) || byId.get(res?.rec?.toolUseResult?.agentId)
      if (!a) {
        push({ kind: 'missing-agent', time, description: input.description || 'subagent' })
        return
      }
      const st = state.get(a.num)
      st.background = Boolean(res?.rec?.toolUseResult?.isAsync || input.run_in_background)
      st.model = input.model || a.meta?.model || ''
      st.role = input.subagent_type || a.meta?.agentType || 'general-purpose'
      st.title = a.meta?.description || input.description || a.id
      const resText = res ? stripReminders(resultText(res.block.content)) : ''
      if (resText && !res.rec?.toolUseResult?.isAsync && !/^Async agent launched/.test(resText)) {
        st.reported = true
        st.thread.push({ kind: 'report', time: hhmm(res.rec.timestamp) || time, text: resText })
      }
      push({ kind: 'agent', agent: a.num })
      cur?.agentNums.push(a.num)
      return
    }
    if (b.name === 'SendMessage') {
      const to = input.to || input.recipient || ''
      const a = byId.get(to)
      const message = typeof input.message === 'string' ? input.message : JSON.stringify(input.message, null, 2)
      if (a) {
        state.get(a.num).thread.push({ kind: 'message', time, quote: input.summary || undefined, text: message || '' })
        push({ kind: 'marker', icon: 'send', time, prefix: '傳訊息給 ', agent: a.num, suffix: `：${input.summary || firstLine(message, 40)}` })
      } else push({ kind: 'marker', icon: 'send', time, prefix: `傳訊息給 ${String(to).slice(0, 12)}：${input.summary || firstLine(message, 40)}` })
      return
    }
    if (b.name === 'TaskStop' || b.name === 'KillShell') {
      const a = byId.get(input.task_id || input.shell_id || input.id)
      if (a) {
        const st = state.get(a.num)
        st.stopped = true
        st.thread.push({ kind: 'stopped', time, text: '主 agent 停止了這個 agent，沒有回報。' })
        push({ kind: 'marker', icon: 'stop', time, prefix: '停止 ', agent: a.num })
        return
      }
    }
    push(toolItem(b, res))
  }

  // ---- subagent ----
  const outAgents = agents.map((a) => {
    const st = state.get(a.num)
    const recs = a.records || []
    const ts = timestamps(recs)
    const aResults = resultsOf(recs)
    let prompt = ''
    let toolCount = 0
    const steps = []
    for (const r of recs) {
      const time = hhmm(r.timestamp)
      if (r.type === 'user') {
        const c = r.message?.content
        if (r.origin?.kind === 'coordinator') {
          const text = stripReminders(resultText(c)).replace(/^The coordinator sent a message while you were working:\n/, '')
          steps.push({ kind: 'message', time, text })
          if (!st.thread.some((t) => t.kind === 'message' && t.text === text)) st.thread.push({ kind: 'message', time, text })
        } else if (typeof c === 'string' && !r.isMeta && !prompt) prompt = stripReminders(c)
        else if (Array.isArray(c) && !r.isMeta && !prompt) {
          const t = c.filter((b) => b.type === 'text').map((b) => stripReminders(b.text)).join('\n')
          if (t) prompt = t
        }
      } else if (r.type === 'assistant') {
        for (const b of r.message?.content || []) {
          if (b.type === 'text') {
            const t = stripReminders(b.text)
            if (t) steps.push({ kind: 'text', time, text: t })
          } else if (b.type === 'tool_use') {
            if (b.name === 'SubagentHandback') {
              steps.push({ kind: 'report', time, text: b.input?.message || '' })
              continue
            }
            toolCount++
            if (b.name === 'Agent' || b.name === 'Task') {
              const child = byToolUse.get(b.id)
              steps.push({ kind: 'tool', name: 'Agent', title: child ? `#${child.num} ${child.meta?.description || child.id}` : b.input?.description || 'subagent' })
            } else steps.push(toolItem(b, aResults.get(b.id)))
          }
        }
      }
    }
    const status = st.stopped ? 'stopped' : st.reported || a.meta?.finished === true ? 'done' : 'running'
    return {
      n: a.num,
      role: st.role || a.meta?.agentType || 'general-purpose',
      title: st.title || a.meta?.description || a.id,
      status,
      background: st.background,
      model: st.model || a.meta?.model || '',
      agentId: a.id.slice(0, 8),
      start: hhmm(ts[0]),
      ...(status === 'running' ? {} : { end: hhmm(ts[ts.length - 1]) }),
      toolCount,
      prompt,
      thread: st.thread,
      steps,
    }
  })

  // ---- 要求的狀態與結果 ----
  const statusOf = new Map(outAgents.map((a) => [a.n, a.status]))
  for (const t of turns) {
    if (t.interrupted) t.status = 'interrupted'
    else if (t.agentNums.some((n) => statusOf.get(n) === 'running')) t.status = 'running'
    const last = [...t.items].reverse().find((i) => i.kind === 'assistant')
    t.result = last ? firstLine(last.text, 60) : ''
    delete t.interrupted
    delete t.agentNums
  }

  // ---- 分支 ----
  const branches = []
  for (const r of records) {
    if (!r.gitBranch || !r.timestamp) continue
    if (branches[branches.length - 1]?.name !== r.gitBranch) branches.push({ name: r.gitBranch, from: hhmm(r.timestamp) })
  }

  const ts = timestamps(records)
  const info = records.find((r) => r.version)
  const aiTitle = [...records].reverse().find((r) => r.type === 'ai-title')?.aiTitle
  return {
    format: FORMAT,
    version: VERSION,
    id: sessionId.slice(0, 8),
    title: title || aiTitle || `Session ${sessionId.slice(0, 8)}`,
    date: ymd(ts[0]),
    start: hhmm(ts[0]),
    end: hhmm(ts[ts.length - 1]),
    exportedAt: `${ymd(now)} ${hhmm(now)}`,
    claudeCodeVersion: info?.version || '',
    branches,
    ...(prev ? { prev } : {}),
    ...(next ? { next } : {}),
    turns,
    agents: outAgents,
  }
}

/** 把物件裡的每個字串都套上 redact（session.json 也要去識別化） */
export function deepMap(value, fn) {
  if (typeof value === 'string') return fn(value)
  if (Array.isArray(value)) return value.map((v) => deepMap(v, fn))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepMap(v, fn)]))
  return value
}
