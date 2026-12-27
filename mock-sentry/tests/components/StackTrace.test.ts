// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import StackTrace from '../../src/components/StackTrace.vue'
import type { ExceptionInfo, StackFrame } from '../../src/stores/events'

const app: StackFrame = {
  function: 'throwTestError',
  filename: 'http://localhost:5174/src/App.vue',
  lineno: 87,
  colno: 9,
  inApp: true,
  generated: { filename: 'http://localhost:5174/src/App.vue', lineno: 117, colno: 10 },
}
const lib = (fn: string, line: number): StackFrame => ({
  function: fn,
  filename: `http://localhost:5174/node_modules/@vue/runtime-core/dist/runtime-core.esm-bundler.js`,
  lineno: line,
  colno: 18,
  inApp: true,
})
const exception: ExceptionInfo = {
  type: 'Error',
  value: '華容道測試錯誤（第 2 步）',
  frames: [app, lib('callWithErrorHandling', 199), lib('callWithAsyncErrorHandling', 206)],
}

describe('StackTrace', () => {
  test('專案 frame 顯示換算後的 /src/App.vue:87，標為「你的程式碼」', () => {
    const wrapper = mount(StackTrace, { props: { exception } })
    expect(wrapper.find('.stack__title').text()).toBe('Error: 華容道測試錯誤（第 2 步）')
    const frame = wrapper.find('.stack__frame--app')
    expect(frame.find('code').text()).toBe('throwTestError')
    expect(frame.find('.stack__file').text()).toBe('/src/App.vue:87:9')
    expect(frame.text()).toContain('你的程式碼')
  })

  test('滑過檔名顯示瀏覽器回報的建置後位置；沒有換算的 frame 沒有提示', async () => {
    const wrapper = mount(StackTrace, { props: { exception } })
    expect(wrapper.find('.stack__frame--app .stack__file').attributes('title')).toBe('建置後的位置：/src/App.vue:117:10')
    await wrapper.find('.stack__toggle').trigger('click')
    const files = wrapper.findAll('.stack__file')
    expect(files[1]!.attributes('title')).toBeUndefined()
  })

  test('函式庫 frame 預設收合，可展開', async () => {
    const wrapper = mount(StackTrace, { props: { exception } })
    expect(wrapper.findAll('.stack__frame')).toHaveLength(1)
    const toggle = wrapper.find('.stack__toggle')
    expect(toggle.text()).toBe('顯示函式庫的 frame（2）')
    await toggle.trigger('click')
    expect(wrapper.findAll('.stack__frame')).toHaveLength(3)
    expect(wrapper.findAll('.stack__file')[1]!.text()).toBe('/node_modules/@vue/runtime-core/dist/runtime-core.esm-bundler.js:199:18')
    expect(toggle.attributes('aria-expanded')).toBe('true')
  })

  test('沒有 frame 時顯示提示；Vite 的 ?v= 不顯示', () => {
    const empty = mount(StackTrace, { props: { exception: { type: null, value: 'msg', frames: [] } } })
    expect(empty.text()).toContain('沒有 stack trace。')
    const versioned = mount(StackTrace, {
      props: { exception: { ...exception, frames: [{ ...app, filename: 'http://localhost:5174/src/main.ts?v=123', generated: undefined }] } },
    })
    expect(versioned.find('.stack__file').text()).toBe('/src/main.ts:87:9')
  })
})
