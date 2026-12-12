import { useEffect, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Delete02Icon } from '@hugeicons/core-free-icons'
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogIcon,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { toast } from '@/components/liquid-glass/glass-toast'
import { CATEGORY_SWATCHES } from '@/constants'
import { normalizeCategoryColor } from '@/domain/color'
import { useStore } from '@/lib/store'
import { tasksStore, taskActions, selectCategoryTaskCount } from '@/stores/tasks'
import type { Category } from '@/domain/types'

/**
 * 分类新建 / 编辑 / 删除对话框。
 * 用 GlassDialog（组件库的 Rise）：标题说明发生了什么、答案最多三个、
 * 主操作在最后、Cancel 永远不是 solid。
 */
export function CategoryDialog({
  open,
  category,
  mode = 'edit',
  onClose,
}: {
  open: boolean
  category: Category | null
  mode?: 'edit' | 'delete'
  onClose: () => void
}): React.ReactNode {
  useStore(tasksStore)
  const isNew = !!category && !category.name
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>(CATEGORY_SWATCHES[0].value)

  useEffect(() => {
    if (!open) return
    if (category) {
      setName(category.name)
      setColor(normalizeCategoryColor(category.color || CATEGORY_SWATCHES[0].value))
    } else {
      setName('')
      setColor(CATEGORY_SWATCHES[0].value)
    }
  }, [open, category])

  const taskCount = category && category.name ? selectCategoryTaskCount(category.name) : 0

  function submit(): void {
    if (!category) return
    if (mode === 'delete') {
      const affected = taskActions.removeCategory(category.name)
      toast.success(
        affected > 0
          ? `已删除分类「${category.name}」，${affected} 个任务变为无分类`
          : `已删除分类「${category.name}」`,
      )
      onClose()
      return
    }
    const trimmed = name.trim()
    if (!trimmed) {
      toast.error('分类名称不能为空')
      return
    }
    if (isNew) {
      const added = taskActions.addCategories([{ name: trimmed, color }])
      if (added === 0) {
        toast.error(`分类「${trimmed}」已存在`)
        return
      }
      toast.success(`已添加分类「${trimmed}」`)
      onClose()
      return
    }
    const result = taskActions.editCategory(category.name, trimmed, color)
    if (!result.ok) {
      toast.error(result.reason ?? '保存分类失败')
      return
    }
    toast.success(`已保存分类「${trimmed}」`)
    onClose()
  }

  if (mode === 'delete') {
    return (
      <GlassDialog alert open={open} onOpenChange={(o) => { if (!o) onClose() }}>
        <GlassDialogContent className="doit-pane">
          <GlassDialogIcon>
            <HugeiconsIcon icon={Delete02Icon} />
          </GlassDialogIcon>
          <GlassDialogTitle>删除分类「{category?.name}」？</GlassDialogTitle>
          <GlassDialogDescription>
            {taskCount > 0
              ? `这个分类下还有 ${taskCount} 个任务，删除后它们会变成「无分类」，任务本身不会被删除。`
              : '分类本身会被移除，删除会同步到其它设备。'}
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose onClick={onClose}>取消</GlassDialogClose>
            <GlassDialogClose variant="solid" onClick={submit}>
              删除分类
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    )
  }

  return (
    <GlassDialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <GlassDialogContent className="doit-pane">
        <GlassDialogTitle>{isNew ? '新建分类' : `编辑分类「${category?.name}」`}</GlassDialogTitle>
        <GlassDialogDescription>
          {isNew ? '分类用来分组管理待办，颜色会同时出现在四端。' : '改名会同步更新该分类下的所有任务。'}
        </GlassDialogDescription>

        <div className="flex flex-col gap-4 px-0.5 py-2">
          <GlassInput
            aria-label="分类名称"
            placeholder="例如：工作、生活、学习"
            value={name}
            onValueChange={(v) => setName(String(v))}
            size="md"
            className="w-full"
          />
          <div className="flex flex-wrap gap-2.5">
            {CATEGORY_SWATCHES.map((s) => {
              const active = normalizeCategoryColor(color) === s.value
              return (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setColor(s.value)}
                  title={s.name}
                  aria-label={s.name}
                  aria-pressed={active}
                  className="size-8 cursor-pointer rounded-full transition-transform hover:scale-110"
                  style={{
                    background: s.value,
                    boxShadow: active
                      ? `0 0 0 2px rgba(255,255,255,.9), 0 0 0 4.5px ${s.value}`
                      : '0 0 0 1px rgba(0,0,0,.08)',
                  }}
                />
              )
            })}
          </div>
        </div>

        <GlassDialogFooter>
          <GlassDialogClose onClick={onClose}>取消</GlassDialogClose>
          <GlassDialogClose variant="solid" onClick={submit}>
            {isNew ? '创建分类' : '保存'}
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}