import { createStore } from '@/lib/store'
import { dayKey, startOfMonth } from '@/domain/date'
import type { PageId, StatsRange } from '@/domain/types'

export interface UIState {
  page: PageId
  range: StatsRange
  calMonth: Date
  calSel: string
  confirmDeleteFor: string | null
  settingDialog: null | { kind: 'add' } | { kind: 'edit'; name: string }
}

export const uiStore = createStore<UIState>({
  page: 'today',
  range: 'month',
  calMonth: startOfMonth(new Date()),
  calSel: dayKey(new Date()),
  confirmDeleteFor: null,
  settingDialog: null,
})

export const uiActions = {
  navigate(page: PageId): void {
    uiStore.set((s) => ({ ...s, page }))
  },
  setRange(range: StatsRange): void {
    uiStore.set((s) => ({ ...s, range }))
  },
  setCalMonth(calMonth: Date): void {
    uiStore.set((s) => ({ ...s, calMonth }))
  },
  setCalSel(calSel: string): void {
    uiStore.set((s) => ({ ...s, calSel }))
  },
  askDelete(uid: string): void {
    uiStore.set((s) => ({ ...s, confirmDeleteFor: uid }))
  },
  closeDelete(): void {
    uiStore.set((s) => ({ ...s, confirmDeleteFor: null }))
  },
  openCategoryDialog(dialog: UIState['settingDialog']): void {
    uiStore.set((s) => ({ ...s, settingDialog: dialog }))
  },
}