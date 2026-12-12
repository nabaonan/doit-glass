import { HugeiconsIcon } from '@hugeicons/react'
import { CheckmarkBadge01Icon } from '@hugeicons/core-free-icons'
import { GlassCard } from '@/components/liquid-glass'
import { CategoryBar } from '@/components/app/CategoryBar'
import { QuickAddBar } from '@/components/app/QuickAddBar'
import { TaskRow } from '@/components/app/TaskRow'
import { useStore } from '@/lib/store'
import { tasksStore, selectVisibleNodes, selectStats } from '@/stores/tasks'

/** 今日待办：分类筛选 + 待办列表 + 快速添加。 */
export function TodayView(): React.ReactNode {
  const state = useStore(tasksStore)
  const nodes = selectVisibleNodes(state)
  const stats = selectStats(state)
  const showCategory = state.filter === 'all'

  return (
    <div className="flex h-full flex-col gap-3">
      <CategoryBar />

      {/* 列表卡片：tint 很低＋几乎不磨砂，让背后的液态金属清晰透出来。
          （原来 0.26/18 反而「更模糊」——tint 高、blur 大就成了奶白毛玻璃，
          想「透明度最低 / 最透」应该是 tint 和 blur 都小。） */}
      <GlassCard
        live
        material="clear"
        tint={0.05}
        blur={0}
        optics={{ frostMix: 0, frostEdge: 1, saturation: 1.15, refraction: 0.7, shadow: 0.5 }}
        className="app-scroll min-h-0 flex-1 overflow-y-auto rounded-[24px] p-2.5"
      >
        {nodes.length === 0 ? (
          <div className="flex h-full min-h-[16rem] flex-col items-center justify-center gap-3 text-center">
            <div className="flex size-16 items-center justify-center rounded-full bg-white/50 dark:bg-white/5">
              <HugeiconsIcon icon={CheckmarkBadge01Icon} className="size-8" style={{ color: '#34C7A8' }} />
            </div>
            <div>
              <p className="text-[15px] font-semibold" style={{ color: 'var(--app-ink-2)' }}>
                这个分类今天没有待办
              </p>
              <p className="mt-1 text-[13px]" style={{ color: 'var(--app-ink-3)' }}>
                歇口气，或在下面添加一条
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            {nodes.map((node) => (
              <TaskRow key={node.uid} node={node} showCategory={showCategory} />
            ))}
          </div>
        )}
      </GlassCard>

      <div className="flex items-center justify-between px-1 text-[12px] font-medium" style={{ color: 'var(--app-ink-3)' }}>
        <span>
          今日 {stats.done}/{stats.total} 已完成
        </span>
        <span>{stats.remaining > 0 ? `还有 ${stats.remaining} 件事` : '今天的都做完了 🌿'}</span>
      </div>

      <QuickAddBar />
    </div>
  )
}