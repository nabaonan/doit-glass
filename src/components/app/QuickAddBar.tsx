import { useContext, useEffect, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Add01Icon, ArrowDown01Icon } from '@hugeicons/core-free-icons'
import { GlassButton, GlassCard, type GlassButtonProps } from '@/components/liquid-glass'
import {
  GlassMenu,
  GlassMenuContent,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuTrigger,
} from '@/components/liquid-glass/glass-menu'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { GlassPopupAnchor, GlassPopupContext } from '@/components/liquid-glass/glass-popup'
import { toast } from '@/components/liquid-glass/glass-toast'
import { PRIORITY_META, PRIORITY_OPTIONS, priorityColor } from '@/constants'
import { normalizeCategoryColor } from '@/domain/color'
import { useStore } from '@/lib/store'
import { tasksStore, taskActions, selectVisibleCategories, selectCurrentCategory } from '@/stores/tasks'
import type { Priority } from '@/domain/types'

/**
 * 快速添加栏：一行 48px 的玻璃控件 —— 优先级菜单、输入框、分类菜单、添加按钮。
 *
 * 组件库规则：
 *  - 一行控件同一高度（48px）：GlassInput 与 GlassButton 用 lg，菜单触发器用 GlassButton lg。
 *  - 「几个取值里选一个」本该用 GlassSelect，但那条规则说的是带标签的表单字段；
 *    这里是一行工具栏，用 GlassMenu（Grow）从按钮里长出来，更贴合行高约束。
 *  - GlassMenuTrigger 走 asChild 时不会放玻璃锚点（GlassButtonGroup 自己会放），
 *    所以这里的按钮要手动补一个 <GlassPopupAnchor>，菜单的玻璃才会从按钮长出来。
 */
export function QuickAddBar(): React.ReactNode {
  const state = useStore(tasksStore)
  const categories = selectVisibleCategories(state)
  const currentCategory = selectCurrentCategory(state)
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState<Priority>(2)
  const [category, setCategory] = useState(currentCategory)
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setCategory(state.filter === 'all' ? categories[0]?.name ?? '' : state.filter)
  }, [state.filter, categories.length])

  function focusInput(): void {
    requestAnimationFrame(() => hostRef.current?.querySelector('input')?.focus())
  }

  function submit(): void {
    const trimmed = title.trim()
    if (!trimmed) {
      toast.warning('请输入待办内容')
      focusInput()
      return
    }
    taskActions.createTop(trimmed, category, priority)
    setTitle('')
    focusInput()
  }

  const pColor = priorityColor(priority) || '#34C7A8'
  const catColor = normalizeCategoryColor(categories.find((c) => c.name === category)?.color)

  return (
    <GlassCard live material="clear" tint={0.32} blur={16} className="flex items-center gap-2.5 rounded-[24px] p-2.5">
      {/* 优先级：点开是一组可选的优先级 */}
      <GlassMenu>
        <GlassMenuTrigger asChild>
          <MenuTriggerButton
            size="lg"
            icon={<HugeiconsIcon icon={ArrowDown01Icon} />}
            iconPosition="end"
            className="shrink-0"
          >
            <span className="flex items-center gap-1.5">
              <span className="chip-dot" style={{ background: pColor }} aria-hidden />
              {PRIORITY_META[priority].label}
            </span>
          </MenuTriggerButton>
        </GlassMenuTrigger>
        <GlassMenuContent align="start" side="top">
          <GlassMenuRadioGroup
            value={String(priority)}
            onValueChange={(v: string) => setPriority(Number(v) as Priority)}
          >
            <GlassMenuLabel>优先级</GlassMenuLabel>
            {PRIORITY_OPTIONS.map((p) => (
              <GlassMenuRadioItem key={p.value} value={String(p.value)}>
                <span className="flex items-center gap-2">
                  <span className="chip-dot" style={{ background: p.color || 'var(--app-ink-3)' }} aria-hidden />
                  {p.label}
                </span>
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuContent>
      </GlassMenu>

      <div ref={hostRef} className="min-w-0 flex-1">
        <GlassInput
          aria-label="新待办内容"
          placeholder="添加待办，回车快速创建…"
          value={title}
          onValueChange={(v) => setTitle(String(v))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              submit()
            }
          }}
          size="lg"
          className="w-full"
        />
      </div>

      {categories.length > 0 && (
        <GlassMenu>
          <GlassMenuTrigger asChild>
            <MenuTriggerButton
              size="lg"
              icon={<HugeiconsIcon icon={ArrowDown01Icon} />}
              iconPosition="end"
              className="shrink-0"
            >
              <span className="flex max-w-[9rem] items-center gap-1.5 truncate">
                <span className="chip-dot" style={{ background: catColor }} aria-hidden />
                <span className="truncate">{category || '无分类'}</span>
              </span>
            </MenuTriggerButton>
          </GlassMenuTrigger>
          <GlassMenuContent align="end" side="top">
            <GlassMenuRadioGroup value={category} onValueChange={(v: string) => setCategory(v)}>
              <GlassMenuLabel>分类</GlassMenuLabel>
              {categories.map((c) => (
                <GlassMenuRadioItem key={c.name} value={c.name}>
                  <span className="flex items-center gap-2">
                    <span
                      className="chip-dot"
                      style={{ background: normalizeCategoryColor(c.color) }}
                      aria-hidden
                    />
                    {c.name}
                  </span>
                </GlassMenuRadioItem>
              ))}
              <GlassMenuRadioItem value="">
                <span className="flex items-center gap-2">
                  <span className="chip-dot" style={{ background: 'var(--app-ink-3)' }} aria-hidden />
                  无分类
                </span>
              </GlassMenuRadioItem>
            </GlassMenuRadioGroup>
          </GlassMenuContent>
        </GlassMenu>
      )}

      <GlassButton
        size="lg"
        material="tinted"
        className="shrink-0 text-white"
        style={{ background: pColor }}
        icon={<HugeiconsIcon icon={Add01Icon} />}
        iconPosition="start"
        onClick={submit}
      >
        添加
      </GlassButton>
    </GlassCard>
  )
}

/**
 * 菜单的触发按钮。
 *
 * 组件库的 GlassMenuTrigger 走 asChild 时不会放玻璃锚点（GlassButtonGroup 自己会放），
 * 这里补一个：锚点铺满按钮，菜单的玻璃才会从这块按钮长成菜单。
 */
function MenuTriggerButton({
  children,
  ...rest
}: { children?: React.ReactNode } & GlassButtonProps): React.ReactNode {
  const popup = useContext(GlassPopupContext)
  return (
    <GlassButton {...rest}>
      {popup && (
        <span className="absolute inset-0" aria-hidden>
          <GlassPopupAnchor popup={popup} />
        </span>
      )}
      {children}
    </GlassButton>
  )
}