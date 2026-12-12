import { useEffect } from 'react'
import { taskActions } from '@/stores/tasks'
import { uiActions } from '@/stores/ui'

/** 聚焦今日页的快速添加输入框（跨越页面切换有一帧延迟）。 */
export function focusQuickAdd(): void {
  uiActions.navigate('today')
  window.setTimeout(() => {
    document.querySelector<HTMLInputElement>('[aria-label="新待办内容"]')?.focus()
  }, 90)
}

/**
 * 全局快捷键（与桌面端一致）：
 * - ⌘/Ctrl + N：回到今日页并聚焦快速添加
 * - Esc：收起行内编辑 / 子任务输入 / 删除确认框
 */
export function useShortcuts(): void {
  useEffect(() => {
    function onKeydown(e: KeyboardEvent): void {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      const inField = tag === 'INPUT' || tag === 'TEXTAREA'

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        focusQuickAdd()
        return
      }

      if (e.key === 'Escape') {
        uiActions.closeDelete()
        taskActions.setInlineEdit(null)
        taskActions.setInlineSub(null)
        if (!inField) (document.activeElement as HTMLElement | null)?.blur()
      }
    }
    window.addEventListener('keydown', onKeydown)
    return () => window.removeEventListener('keydown', onKeydown)
  }, [])
}