import { useMemo, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { MenuContextTrigger } from '@ui-sdk/react/menu'
import { Add01Icon, Delete02Icon, Edit02Icon, Folder01Icon } from '@hugeicons/core-free-icons'
import { GlassButtonGroup, GlassButtonGroupItem, GlassTabs, type GlassTabOption } from '@/components/liquid-glass'
import {
  GlassMenu,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuSeparator,
} from '@/components/liquid-glass/glass-menu'
import { useStore } from '@/lib/store'
import { tasksStore, taskActions, selectCategoryOpenCount } from '@/stores/tasks'
import { normalizeCategoryColor } from '@/domain/color'
import type { Category } from '@/domain/types'
import { CategoryDialog } from './CategoryDialog'
import { ContextGlassAnchor } from './ContextAnchor'

/** 「全部」在 GlassTabs 里的取值。 */
const ALL = 'all'

/**
 * 分类筛选条。
 *
 * 组件库规则：
 *  - 切换分类用 **GlassTabs**（分段控件的玻璃透镜会滑到选中项），这是组件库对
 *    「几个互斥选项里选一个」的标准表达，比自绘胶囊更统一；
 *  - 「添加分类」是一个独立的玻璃按钮，点击直接弹 GlassDialog 输入名称与颜色；
 *  - **没有编辑按钮** —— 右键某个分类 tab 弹出玻璃菜单，选「编辑分类 / 删除分类」。
 *    右键命中靠「事件目标 → 最近的 role=radio → 在组内的序号 → 分类名」映射，
 *    不给 DOM 打标记。
 */
export function CategoryBar(): React.ReactNode {
  const { filter, categories } = useStore(tasksStore)
  const [editing, setEditing] = useState<Category | null>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)
  const [creating, setCreating] = useState(false)
  const [menuFor, setMenuFor] = useState<Category | null>(null)
  // 右键菜单的玻璃锚点：只在菜单打开期间挂载（常驻会画出小圆球残留在页面）
  const [anchorPos, setAnchorPos] = useState<{ x: number; y: number } | null>(null)
  const tabsRef = useRef<HTMLDivElement>(null)

  const visible = useMemo(() => categories.filter((c) => c.deletedAt === null), [categories])
  // 新建分类的占位对象：保持同一份引用，否则对话框每次重绘都会清掉刚输入的名字
  const blank = useMemo<Category>(
    () => ({ name: '', color: '', sortOrder: 0, updatedAt: 0, deletedAt: null }),
    [],
  )

  const options = useMemo<GlassTabOption<string>[]>(
    () => [
      { value: ALL, label: '全部' },
      ...visible.map((c) => {
        const color = normalizeCategoryColor(c.color)
        const count = selectCategoryOpenCount(c.name)
        return {
          value: c.name,
          label: (
            <span className="flex items-center gap-1.5">
              <span className="chip-dot" style={{ background: color }} aria-hidden />
              {c.name}
              {count > 0 && (
                <span className="rounded-full bg-black/10 px-1.5 text-[11px] font-bold tabular-nums dark:bg-white/15">
                  {count}
                </span>
              )}
            </span>
          ),
        }
      }),
    ],
    // selectCategoryOpenCount 依赖任务状态，filter 变化时要重算计数
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visible, filter],
  )

  // 选中项的透镜颜色：选中的是分类时直接用分类色（「全部」保持玻璃默认的白）。
  // highlightClassName 的背景色就是 GlassLens 的颜色（组件库注释原文），
  // 动态色经 CSS 变量传入 —— Tailwind 任意值 bg-[var(--cat-hl)]。
  const selectedColor = filter === ALL ? null : normalizeCategoryColor(visible.find((c) => c.name === filter)?.color ?? '')

  return (
    <div className="flex items-center gap-3">
      <div className="app-scroll flex min-w-0 flex-1 items-center overflow-x-auto py-0.5">
        <GlassMenu
          onOpenChangeComplete={(open) => {
            // 只卸载锚点；menuFor 保留到下次右键重设（关闭动画期间内容不能闪空）
            if (!open) setAnchorPos(null)
          }}
        >
          <MenuContextTrigger
            className="relative min-w-0"
            onContextMenu={(e) => {
              // MenuContextTrigger 负责「右键打开菜单」，这里只补两件事：
              // 记住命中的分类、把玻璃锚点摆到指针处。
              const hit = (e.target as HTMLElement).closest<HTMLElement>('[role="radio"]')
              const root = tabsRef.current
              if (!hit || !root) return
              const items = Array.from(root.querySelectorAll<HTMLElement>('[role="radio"]'))
              const index = items.indexOf(hit)
              const name = index >= 0 ? options[index]?.value : undefined
              const target = name ? visible.find((c) => c.name === name) : undefined
              // 「全部」不可编辑：不设 menuFor，菜单里自然什么都不渲染
              setMenuFor(target ?? null)
              if (target) setAnchorPos({ x: e.clientX, y: e.clientY })
            }}
          >
            <div ref={tabsRef} className="min-w-0" style={{ ['--cat-hl' as string]: selectedColor ?? '#ffffff' }}>
              <GlassTabs
                aria-label="分类筛选"
                value={filter}
                onValueChange={(v) => taskActions.setFilter(v)}
                options={options}
                size="md"
                highlightClassName={selectedColor ? 'bg-[var(--cat-hl)] dark:bg-[var(--cat-hl)]' : undefined}
              />
            </div>
          </MenuContextTrigger>
          <ContextGlassAnchor pos={anchorPos} />
          <GlassMenuContent align="start" side="bottom">
            {menuFor && (
              <>
                <GlassMenuItem onSelect={() => setEditing(menuFor)}>
                  <span className="flex items-center gap-2">
                    <HugeiconsIcon icon={Edit02Icon} className="size-4" /> 编辑分类
                  </span>
                </GlassMenuItem>
                <GlassMenuItem onSelect={() => taskActions.setFilter(menuFor.name)}>
                  <span className="flex items-center gap-2">
                    <HugeiconsIcon icon={Folder01Icon} className="size-4" /> 只看这个分类
                  </span>
                </GlassMenuItem>
                <GlassMenuSeparator />
                <GlassMenuItem destructive onSelect={() => setDeleting(menuFor)}>
                  <span className="flex items-center gap-2">
                    <HugeiconsIcon icon={Delete02Icon} className="size-4" /> 删除分类
                  </span>
                </GlassMenuItem>
              </>
            )}
          </GlassMenuContent>
        </GlassMenu>
      </div>

      {/* 添加分类：直接弹窗输入分类信息（不再有编辑按钮） */}
      <GlassButtonGroup aria-label="分类操作">
        <GlassButtonGroupItem aria-label="添加分类" onClick={() => setCreating(true)}>
          <HugeiconsIcon icon={Add01Icon} />
        </GlassButtonGroupItem>
      </GlassButtonGroup>

      <CategoryDialog open={creating} category={blank} onClose={() => setCreating(false)} />
      <CategoryDialog open={editing !== null} category={editing} onClose={() => setEditing(null)} />
      <CategoryDialog
        open={deleting !== null}
        category={deleting}
        mode="delete"
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}