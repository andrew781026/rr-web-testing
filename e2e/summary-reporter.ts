import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter'

/**
 * Writes a Markdown summary of the run for the CI run page: a line of totals, then one table per
 * spec file with each test's result, title, description (the `about()` annotation), duration and
 * a thumbnail of its final screen; the `snap()` checkpoints are linked under the description.
 * Output goes to `summary/`:
 *   summary/README.md   images under $E2E_SCREENSHOT_BASE_URL (CI: the e2e-screenshots branch),
 *                       or relative to summary/ when it is unset (open it locally)
 *   summary/TEXT.md     the same tables without the screenshot column, for runs that can't publish
 *                       images (fork PRs)
 *   summary/shots/      the screenshots, t<NN>-<n>.png
 */
const OUT = 'summary'
const THUMB_WIDTH = 320
const STATUS: Record<string, string> = {
  passed: '✅',
  failed: '❌',
  timedOut: '⏱️',
  skipped: '⏭️',
  interrupted: '⛔',
}

interface Row {
  test: TestCase
  result: TestResult
}

interface Shot {
  name: string
  file: string
}

export default class SummaryReporter implements Reporter {
  private rootDir = ''
  private rows = new Map<string, Row>()

  onBegin(config: FullConfig, _suite: Suite) {
    this.rootDir = config.rootDir
    rmSync(OUT, { recursive: true, force: true })
    mkdirSync(join(OUT, 'shots'), { recursive: true })
  }

  /** Called once per attempt; the last attempt is the one reported. */
  onTestEnd(test: TestCase, result: TestResult) {
    this.rows.set(test.id, { test, result })
  }

  onEnd(full: FullResult) {
    const base = (process.env.E2E_SCREENSHOT_BASE_URL ?? '').replace(/\/$/, '')
    const url = (file: string) => `${base ? `${base}/shots` : 'shots'}/${file}`
    const rows = [...this.rows.values()]
    const byFile = new Map<string, Row[]>()
    for (const row of rows) {
      const file = relative(this.rootDir, row.test.location.file)
      byFile.set(file, [...(byFile.get(file) ?? []), row])
    }

    const count = (...s: string[]) => rows.filter((r) => s.includes(r.result.status)).length
    const totals = [
      `${count('passed')} passed`,
      count('failed', 'timedOut', 'interrupted') ? `${count('failed', 'timedOut', 'interrupted')} failed` : '',
      count('skipped') ? `${count('skipped')} skipped` : '',
      `${rows.length} total`,
      `${(full.duration / 1000).toFixed(1)}s`,
    ].filter(Boolean)
    const head = ['## E2E 測試結果', '', `**${totals.join(' · ')}**`, '']
    const withImages = [...head]
    const textOnly = [...head]

    let n = 0
    for (const [file, fileRows] of byFile) {
      withImages.push(`### ${file}`, '', '| | 測試 | 時間 | 截圖 |', '|:-:|---|--:|:-:|')
      textOnly.push(`### ${file}`, '', '| | 測試 | 時間 |', '|:-:|---|--:|')
      for (const { test, result } of fileRows) {
        n += 1
        const shots = this.saveShots(`t${String(n).padStart(2, '0')}`, result)
        // the final screen is the thumbnail; named checkpoints are linked under the description
        const final = shots.find((s) => s.name === '最終畫面') ?? shots[shots.length - 1]
        const steps = shots.filter((s) => s !== final)

        const status = STATUS[result.status] ?? result.status
        const title = test.titlePath().slice(3).join(' › ') // drop root, project and file
        const description =
          test.annotations.find((a) => a.type === 'description')?.description ?? '（未提供描述，請用 about() 補上）'
        const error = result.error?.message
          ? `<br>❗ <code>${cell(stripAnsi(result.error.message).split('\n')[0].slice(0, 200))}</code>`
          : ''
        const time = `${(result.duration / 1000).toFixed(1)}s`
        const text = `<b>${cell(title)}</b><br>${cell(description)}${error}`

        const stepLinks = steps.length
          ? `<br>關鍵步驟：${steps.map((s) => `<a href="${url(s.file)}">${cell(s.name)}</a>`).join('、')}`
          : ''
        const thumb = final
          ? `<a href="${url(final.file)}"><img src="${url(final.file)}" width="${THUMB_WIDTH}" alt="${cell(final.name)}"></a>`
          : '（只呼叫 API，沒有畫面）'
        withImages.push(`| ${status} | ${text}${stepLinks} | ${time} | ${thumb} |`)

        const stepNames = steps.length ? `<br>關鍵步驟：${steps.map((s) => cell(s.name)).join('、')}` : ''
        textOnly.push(`| ${status} | ${text}${stepNames} | ${time} |`)
      }
      withImages.push('')
      textOnly.push('')
    }

    writeFileSync(join(OUT, 'README.md'), withImages.join('\n'))
    writeFileSync(join(OUT, 'TEXT.md'), textOnly.join('\n'))
  }

  /** Copies a result's PNG attachments into summary/shots; the automatic one is named 最終畫面. */
  private saveShots(id: string, result: TestResult): Shot[] {
    const shots: Shot[] = []
    for (const a of result.attachments) {
      if (a.contentType !== 'image/png') continue
      const file = `${id}-${shots.length + 1}.png`
      const target = join(OUT, 'shots', file)
      if (a.body) writeFileSync(target, a.body)
      else if (a.path) copyFileSync(a.path, target)
      else continue
      shots.push({ name: a.name === 'screenshot' ? '最終畫面' : a.name, file })
    }
    return shots
  }

  printsToStdio() {
    return false
  }
}

/** Escapes text for an HTML-in-Markdown table cell (`|` would end the cell). */
const cell = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\|/g, '&#124;')
// eslint-disable-next-line no-control-regex
const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '')
