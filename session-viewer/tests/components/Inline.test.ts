// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, test } from 'vitest'
import { nextTick } from 'vue'
import Blocks from '../../src/components/Blocks.vue'
import Inline from '../../src/components/Inline.vue'
import { view } from '../../src/state'

afterEach(() => {
  view.query = ''
})

describe('Inline', () => {
  test('紀錄裡的 HTML 一律當文字顯示', () => {
    const w = mount(Inline, { props: { text: '<img src=x onerror="alert(1)"> <b>粗</b>' } })
    expect(w.find('img').exists()).toBe(false)
    expect(w.find('b').exists()).toBe(false)
    expect(w.text()).toBe('<img src=x onerror="alert(1)"> <b>粗</b>')
  })
  test('去識別化的值顯示原字串並附上說明', () => {
    const w = mount(Inline, { props: { text: '作者 <email>，cat ~/.env，GH_TOKEN=<redacted>' } })
    const rd = w.findAll('.rd')
    expect(rd.map((r) => [r.text(), r.attributes('title')])).toEqual([
      ['<email>', '已去識別化：email'],
      ['~', '已去識別化：家目錄'],
      ['GH_TOKEN=<redacted>', '已去識別化：token'],
    ])
  })
  test('搜尋標示：特殊字元照字面、清空後移除', async () => {
    const w = mount(Inline, { props: { text: 'f(x) * <tag> `code(x)`' } })
    view.query = '('
    await nextTick()
    expect(w.findAll('mark[data-hit]')).toHaveLength(2)
    view.query = '<'
    await nextTick()
    expect(w.findAll('mark').map((m) => m.text())).toEqual(['<'])
    view.query = ''
    await nextTick()
    expect(w.findAll('mark')).toHaveLength(0)
  })
  test('search=false 不標示', async () => {
    view.query = 'a'
    const w = mount(Inline, { props: { text: 'abc', search: false } })
    await nextTick()
    expect(w.find('mark').exists()).toBe(false)
  })
})

describe('Blocks', () => {
  test('回報的清單與表格', () => {
    const w = mount(Blocks, { props: { text: '### 完成\n- 一\n- 二\n| token | 深色 |\n|---|---|\n| --bg | #121218 |' } })
    expect(w.get('h4').text()).toBe('完成')
    expect(w.findAll('li')).toHaveLength(2)
    expect(w.findAll('table.mini td').map((t) => t.text())).toEqual(['--bg', '#121218'])
  })
})
