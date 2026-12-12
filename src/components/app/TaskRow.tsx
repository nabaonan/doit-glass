import { useEffect, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { MenuContextTrigger } from '@ui-sdk/react/menu'
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  Delete02Icon,
  Edit02Icon,
  Flag02Icon,
  Folder01Icon,
} from '@hugeicons/core-free-icons'
import { GlassMenu, GlassMenuContent, GlassMenuItem, GlassMenuSub, GlassMenuSubContent, GlassMenuSubTrigger, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuSeparator } from '@/components/liquid-glass/glass-menu'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { Checkbox } from '@/components/liquid-glass/controls/Checkbox'
import { PRIORITY_META, PRIORITY_OPTIONS, priorityColor } from '@/constants'
import { categoryTint, normalizeCategoryColor } from '@/domain/color'
import { liveSubs } from '@/domain/taskTree'
import { useStore } from '@/lib/store'
import { tasksStore, taskActions, selectVisibleCategories } from '@/stores/tasks'
import { uiActions } from '@/stores/ui'
import type { Category, Priority, TaskNode } from '@/domain/types'
import { ContextGlassAnchor } from './ContextAnchor'

/**
 * 单条任务（含子任务递归）。
 *
 * 组件库规则：
 *  - 玻璃只给控件：这里的「完成勾选」是 Checkbox、「操作」是 GlassMenu，
 *    任务卡片本身是纯面板（.task-row），绝不套 GlassCard。
 *  - 长按完成：进度用纯 CSS 填充，不引入额外的玻璃引擎。
 *
 * 交互：
 *  - 文字与整行垂直居中；
 *  - 行右侧没有编辑按钮，**右键任务行**弹出玻璃菜单：
 *      编辑（只改标题）/ 添加子任务 / 设置优先级 / 移动到分类 / 删除；
 *  - 「编辑」只调整文字，不动优先级与分类；子任务**不提供分类**（分类永远跟随父任务）。
 */
export function TaskRow({
  node,
  isSub = false,
  showCategory = false,
}: {
  node: TaskNode
  isSub?: boolean
  showCategory?: boolean
}): React.ReactNode {
  const state = useStore(tasksStore)
  const editing = state.inlineEditFor === node.uid
  const adding = state.inlineSubFor === node.uid
  const kids = liveSubs(node)
  const hasSubs = kids.length > 0
  const expanded = adding || (hasSubs && !state.collapsed[node.uid])

  // 右键菜单的玻璃锚点：只在菜单打开期间挂载（常驻会画出小圆球残留在页面）
  const [anchorPos, setAnchorPos] = useState<{ x: number; y: number } | null>(null)

  // 子任务分类向上溯源到父任务（子任务编辑不提供分类）
  const effectiveCategory = (() => {
    if (!isSub) return node.category
    let parent = node.parentUid ? state.index.get(node.parentUid) : undefined
    let guard = 0
    while (parent && guard++ < 32) {
      if (parent.category) return parent.category
      parent = parent.parentUid ? state.index.get(parent.parentUid) : undefined
    }
    return node.category
  })()
  const cat = state.categories.find((c) => c.name === effectiveCategory)
  const catColor = normalizeCategoryColor(cat?.color)

  return (
    <div className="flex flex-col">
      <GlassMenu
        onOpenChangeComplete={(open) => {
          // 菜单完全关闭后（含收场动画）卸载锚点，页面不残留小圆球
          if (!open) setAnchorPos(null)
        }}
      >
        <MenuContextTrigger
          title="右键打开菜单"
          className={`task-row group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 ${node.done ? 'is-done' : ''} ${isSub ? 'ml-7' : ''}`}
          style={{ ['--done-color' as string]: catColor }}
          onContextMenu={(e) => {
            // 记下指针位置：玻璃从指针处的小方块长成菜单
            setAnchorPos({ x: e.clientX, y: e.clientY })
          }}
        >
          <Checkbox
            checked={node.done}
            onChange={() => {
              if (!hasSubs) taskActions.toggleDone(node.uid)
            }}
            shape="circle"
            size="md"
            color={catColor}
            disabled={node.done || hasSubs}
            label=""
          />

          <div className="min-w-0 flex-1">
            {editing ? (
              <InlineEditor
                value={node.title}
                onCommit={(v) => {
                  taskActions.rename(node.uid, v)
                  taskActions.setInlineEdit(null)
                }}
                onCancel={() => taskActions.setInlineEdit(null)}
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (hasSubs) taskActions.toggleCollapsed(node.uid)
                }}
                className={`block w-full cursor-default text-left text-[14.5px] leading-6 font-medium ${hasSubs ? 'cursor-pointer' : ''}`}
                style={{ color: node.done ? 'var(--app-ink-3)' : 'var(--app-ink)' }}
              >
                <span className={node.done ? 'line-through decoration-1' : ''}>{node.title}</span>
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {showCategory && !isSub && cat && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{ color: catColor, background: categoryTint(catColor, 0.14) }}
              >
                <span className="chip-dot" style={{ background: catColor }} aria-hidden />
                {cat.name}
              </span>
            )}
            {node.priority > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold"
                style={{
                  color: priorityColor(node.priority),
                  background: `color-mix(in srgb, ${priorityColor(node.priority)} 14%, transparent)`,
                }}
              >
                <HugeiconsIcon icon={Flag02Icon} className="size-3" />
                {PRIORITY_META[node.priority].label}
              </span>
            )}
            {hasSubs && (
              <button
                type="button"
                onClick={() => taskActions.toggleCollapsed(node.uid)}
                aria-label={expanded ? '收起子任务' : '展开子任务'}
                className="flex size-6 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--app-ink-3)' }}
              >
                <HugeiconsIcon icon={expanded ? ArrowUp01Icon : ArrowDown01Icon} className="size-3.5" />
              </button>
            )}
          </div>
        </MenuContextTrigger>

        <ContextGlassAnchor pos={anchorPos} />

        <GlassMenuContent align="start" side="bottom">
          <TaskMenuItems node={node} isSub={isSub} />
        </GlassMenuContent>
      </GlassMenu>

      {(hasSubs || adding) && expanded && (
        <div className="flex flex-col gap-0.5 pl-2">
          {adding && !node.done && (
            <div className="ml-7">
              <InlineEditor
                placeholder="子任务内容，回车添加…"
                onCommit={(v) => {
                  taskActions.createSub(node.uid, v)
                  taskActions.setInlineSub(null)
                }}
                onCancel={() => taskActions.setInlineSub(null)}
                autoFocus
              />
            </div>
          )}
          {kids.map((child) => (
            <TaskRow key={child.uid} node={child} isSub showCategory={false} />
          ))}
        </div>
      )}
    </div>
  )
}

/** 任务操作菜单：编辑（只改文字）/ 添加子任务 / 设置优先级 / 移动到分类 / 删除。 */
function TaskMenuItems({ node, isSub }: { node: TaskNode; isSub: boolean }): React.ReactNode {
  const categories = selectVisibleCategories()
  return (
    <>
      {!node.done && (
        <GlassMenuItem onSelect={() => taskActions.setInlineEdit(node.uid)}>
          <span className="flex items-center gap-2">
            <HugeiconsIcon icon={Edit02Icon} className="size-4" /> 编辑
          </span>
        </GlassMenuItem>
      )}
      {!node.done && !isSub && (
        <GlassMenuItem onSelect={() => taskActions.setInlineSub(node.uid)}>
          <span className="flex items-center gap-2">
            <HugeiconsIcon icon={Add01Icon} className="size-4" /> 添加子任务
          </span>
        </GlassMenuItem>
      )}
      {!node.done && (
        <GlassMenuSub>
          <GlassMenuSubTrigger>
            <span className="flex items-center gap-2">
              <HugeiconsIcon icon={Flag02Icon} className="size-4" /> 设置优先级
            </span>
          </GlassMenuSubTrigger>
          <GlassMenuSubContent>
            <GlassMenuRadioGroup
              value={String(node.priority)}
              onValueChange={(v: string) => taskActions.setPriority(node.uid, Number(v) as Priority)}
            >
              {PRIORITY_OPTIONS.map((p) => (
                <GlassMenuRadioItem key={p.value} value={String(p.value)}>
                  <span className="flex items-center gap-2">
                    <span
                      className="chip-dot"
                      style={{ background: p.color || 'var(--app-ink-3)' }}
                      aria-hidden
                    />
                    {p.label}
                  </span>
                </GlassMenuRadioItem>
              ))}
            </GlassMenuRadioGroup>
          </GlassMenuSubContent>
        </GlassMenuSub>
      )}
      {/* 子任务不能设分类：分类永远跟随父任务 */}
      {!node.done && !isSub && categories.length > 0 && (
        <GlassMenuSub>
          <GlassMenuSubTrigger>
            <span className="flex items-center gap-2">
              <HugeiconsIcon icon={Folder01Icon} className="size-4" /> 移动到分类
            </span>
          </GlassMenuSubTrigger>
          <GlassMenuSubContent>
            <GlassMenuRadioGroup
              value={node.category}
              onValueChange={(v: string) => taskActions.setCategory(node.uid, v)}
            >
              {categories.map((c: Category) => (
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
            </GlassMenuRadioGroup>
          </GlassMenuSubContent>
        </GlassMenuSub>
      )}
      <GlassMenuSeparator />
      <GlassMenuItem destructive onSelect={() => uiActions.askDelete(node.uid)}>
        <span className="flex items-center gap-2">
          <HugeiconsIcon icon={Delete02Icon} className="size-4" /> 删除
        </span>
      </GlassMenuItem>
    </>
  )
}

/** 行内编辑 / 添加子任务的输入框：组件库自带的玻璃输入框。 */
function InlineEditor({
  value = '',
  placeholder = '任务内容，回车保存…',
  onCommit,
  onCancel,
  autoFocus,
}: {
  value?: string
  placeholder?: string
  onCommit: (v: string) => void
  onCancel: () => void
  autoFocus?: boolean
}): React.ReactNode {
  const [draft, setDraft] = useState(value)
  return (
    <GlassInput
      size="sm"
      clearable={false}
      value={draft}
      onValueChange={(v) => setDraft(String(v))}
      placeholder={placeholder}
      className="w-full"
      inputClassName="font-medium"
      autoFocus
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          onCommit(draft)
        } else if (e.key === 'Escape') {
          e.preventDefault()
          onCancel()
        }
      }}
      onBlur={() => onCommit(draft)}
    />
  )
}
