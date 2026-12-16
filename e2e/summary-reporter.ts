import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import type { FullConfig, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter'

/**
 * Writes a Markdown summary of the run for the CI run page: every test with its description
 * (the `about()` annotation), result, duration and screenshots (`snap()` checkpoints and the final
 * screen). Output goes to `summary/`:
 *   summary/README.md   images linked under $E2E_SCREENSHOT_BASE_URL (CI: the e2e-screenshots branch),
 *                       or relative to summary/ when it is unset (open it locally)
 *   summary/TEXT.md     the same without images, for runs that can't publish them (fork PRs)
 *   summary/shots/      the screenshots, t<NN>-<n>.png
 */
const OUT = 'summary'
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

  onEnd() {
    const base = (process.env.E2E_SCREENSHOT_BASE_URL ?? '').replace(/\/$/, '')
    const rows = [...this.rows.values()]
    const byFile = new Map<string, Row[]>()
    for (const row of rows) {
      const file = relative(this.rootDir, row.test.location.file)
      byFile.set(file, [...(byFile.get(file) ?? []), row])
    }

    const count = (s: string) => rows.filter((r) => r.result.status === s).length
    const head = [
      '## E2E 測試結果',
      '',
      `${rows.length} 個測試：✅ ${count('passed')} 通過` +
        (count('failed') + count('timedOut') ? `、❌ ${count('failed') + count('timedOut')} 失敗` : '') +
        (count('skipped') ? `、⏭️ ${count('skipped')} 略過` : ''),
      '',
    ]
    const withImages = [...head]
    const textOnly = [...head]

    let n = 0
    for (const [file, fileRows] of byFile) {
      withImages.push(`### ${file}`, '')
      textOnly.push(`### ${file}`, '')
      for (const { test, result } of fileRows) {
        n += 1
        const id = `t${String(n).padStart(2, '0')}`
        const description =
          test.annotations.find((a) => a.type === 'description')?.description ?? '（未提供描述，請用 about() 補上）'
        const title = `${STATUS[result.status] ?? result.status} <b>${escape(test.title)}</b>（${(result.duration / 1000).toFixed(1)} 秒）`

        const shots: { name: string; file: string }[] = []
        for (const a of result.attachments) {
          if (a.contentType !== 'image/png') continue
          const name = a.name === 'screenshot' ? '最終畫面' : a.name
          const file = `${id}-${shots.length + 1}.png`
          const target = join(OUT, 'shots', file)
          if (a.body) writeFileSync(target, a.body)
          else if (a.path) copyFileSync(a.path, target)
          else continue
          shots.push({ name, file })
        }
        const error = result.error?.message ? ['', '```', stripAnsi(result.error.message).slice(0, 1500), '```'] : []

        textOnly.push(
          `- ${title}<br>${escape(description)}` +
            (shots.length ? `<br>截圖：${shots.map((s) => escape(s.name)).join('、')}` : ''),
        )
        withImages.push(
          result.status === 'passed' ? '<details>' : '<details open>',
          `<summary>${title}<br>${escape(description)}</summary>`,
          '',
          shots.length
            ? shots
                .map(
                  (s) =>
                    `<b>${escape(s.name)}</b><br><img src="${base ? `${base}/shots` : 'shots'}/${s.file}" width="640" alt="${escape(s.name)}">`,
                )
                .join('<br><br>\n')
            : '（只呼叫 API，沒有畫面）',
          ...error,
          '',
          '</details>',
          '',
        )
      }
      textOnly.push('')
    }

    writeFileSync(join(OUT, 'README.md'), withImages.join('\n'))
    writeFileSync(join(OUT, 'TEXT.md'), textOnly.join('\n'))
  }

  printsToStdio() {
    return false
  }
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// eslint-disable-next-line no-control-regex
const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '')
