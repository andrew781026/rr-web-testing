import { reactive } from 'vue'
import type { ViewMode } from './lib/filter'

/** 各元件共用的檢視狀態（搜尋字串、篩選、全部展開／收合） */
export const view = reactive({
  query: '',
  mode: 'all' as ViewMode,
  showTools: true,
  showSystem: false,
  /** 「全部展開／全部收合」：每按一次 tick 加一，各元件依 expandAll 設定自己的展開狀態 */
  expandAll: false,
  tick: 0,
})

export function setAllExpanded(open: boolean) {
  view.expandAll = open
  view.tick++
}
