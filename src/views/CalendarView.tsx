import { useMemo } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowLeft01Icon, ArrowRight01Icon, Calendar03Icon, CheckmarkCircle02Icon } from '@hugeicons/core-free-icons'
import { GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator, GlassCard } from '@/components/liquid-glass'
import { MonthCalendar } from '@/components/app/Charts'
import { addMonths, dayKey, startOfMonth } from '@/domain/date'
import { dailyCounts } from '@/domain/stats'
import { categoryTint, normalizeCategoryColor } from '@/domain/color'
import { useStore } from '@/lib/store'
import { tasksStore } from '@/stores/tasks'
import { uiStore, uiActions } from '@/stores/ui'

/**
 * 月视图：桌面端左右布局 —— 左侧完整月历，右侧选中日期的完成清单。
 *
 * 日历不再是「随高度拉伸的大格子」，而是按正常日历尺寸（格子 ≤ 56px）居中排版；
 * 选中的那一天由组件库的 GlassLens 当游标，换日期时玻璃从旧格子滑到新格子。
 */
export function CalendarView(): React.ReactNode {
  const state = useStore(tasksStore)
  const { calMonth, calSel } = useStore(uiStore)

  const doneByDay = useMemo(() => dailyCounts(state.root, 'year', state.today), [state.root, state.today])
  const todayKey = dayKey(new Date())

  const dayTasks = useMemo(
    () =>
      [...state.index.values()].filter(
        (n) =>
          n.parentUid === null && n.done && n.completedAt !== null && dayKey(n.completedAt) === calSel,
      ),
    [state.index, calSel],
  )

  const monthDone = useMemo(() => {
    const prefix = `${calMonth.getFullYear()}-${String(calMonth.getMonth() + 1).padStart(2, '0')}`
    let n = 0
    for (const [k, v] of doneByDay) if (k.startsWith(prefix)) n += v
    return n
  }, [doneByDay, calMonth])

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      {/* ---------- 左：完整月历（卡片贴合日历内容高度，不再被窗口高度拉长） ---------- */}
      <GlassCard
        live
        material="clear"
        tint={0.34}
        blur={16}
        className="flex min-h-[22rem] flex-col gap-5 self-start rounded-[24px] p-6"
      >
        <div className="flex items-center justify-between gap-3">
          {/* 左侧留白与右侧「回到今天」等宽，让「翻月｜月份｜翻月」整组水平居中 */}
          <span className="w-[86px]" aria-hidden />
          <div className="flex items-center gap-2">
            <GlassButtonGroup aria-label="翻月">
              <GlassButtonGroupItem aria-label="上个月" onClick={() => uiActions.setCalMonth(addMonths(calMonth, -1))}>
                <HugeiconsIcon icon={ArrowLeft01Icon} />
              </GlassButtonGroupItem>
              <GlassButtonGroupSeparator />
              <GlassButtonGroupItem aria-label="下个月" onClick={() => uiActions.setCalMonth(addMonths(calMonth, 1))}>
                <HugeiconsIcon icon={ArrowRight01Icon} />
              </GlassButtonGroupItem>
            </GlassButtonGroup>
            <h2 className="min-w-[132px] text-center text-[17px] font-bold tabular-nums" style={{ color: 'var(--app-ink)' }}>
              {calMonth.getFullYear()} 年 {calMonth.getMonth() + 1} 月
            </h2>
            <GlassButtonGroup aria-label="日历定位">
              <GlassButtonGroupItem
                aria-label="回到今天"
                onClick={() => {
                  uiActions.setCalMonth(startOfMonth(new Date()))
                  uiActions.setCalSel(dayKey(new Date()))
                }}
              >
                <HugeiconsIcon icon={Calendar03Icon} />
                <span className="ml-1.5">回到今天</span>
              </GlassButtonGroupItem>
            </GlassButtonGroup>
          </div>
          <span className="w-[86px] text-right text-[11.5px] font-medium tabular-nums" style={{ color: 'var(--app-ink-3)' }}>
            本月 {monthDone} 项
          </span>
        </div>

        {/* 日历按容器自适应，格子边长夹在 36–76px：桌面端是正常日历大小，不会被拉长 */}
        <MonthCalendar
          year={calMonth.getFullYear()}
          month={calMonth.getMonth()}
          selected={calSel}
          today={todayKey}
          doneByDay={doneByDay}
          onSelect={(key) => uiActions.setCalSel(key)}
        />
      </GlassCard>

      {/* ---------- 右：选中日期的完成清单 ---------- */}
      <GlassCard
        live
        material="clear"
        tint={0.34}
        blur={16}
        className="flex min-h-[18rem] min-w-0 flex-col rounded-[24px] p-5"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[15px] font-bold" style={{ color: 'var(--app-ink)' }}>
            {formatSel(calSel)}
          </h2>
          <span className="text-[12px] font-semibold tabular-nums" style={{ color: 'var(--app-ink-3)' }}>
            {dayTasks.length} 项完成
          </span>
        </div>

        <div className="app-scroll mt-3 min-h-0 flex-1 overflow-y-auto">
          {dayTasks.length === 0 ? (
            <div className="flex h-full min-h-[10rem] flex-col items-center justify-center gap-2 text-center">
              <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-7" style={{ color: 'var(--app-ink-3)' }} />
              <p className="text-[13px]" style={{ color: 'var(--app-ink-3)' }}>
                这天没有完成的待办
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {dayTasks.map((n) => {
                const cat = state.categories.find((c) => c.name === n.category)
                const color = normalizeCategoryColor(cat?.color)
                return (
                  <li
                    key={n.uid}
                    className="flex items-center gap-2.5 rounded-xl px-2.5 py-2"
                    style={{ background: 'color-mix(in srgb, var(--app-ink) 3%, transparent)' }}
                  >
                    <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4 shrink-0" style={{ color }} />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium" style={{ color: 'var(--app-ink-2)' }}>
                      {n.title}
                    </span>
                    {cat && (
                      <span
                        className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                        style={{ color, background: categoryTint(color, 0.14) }}
                      >
                        {cat.name}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </GlassCard>
    </div>
  )
}

function formatSel(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const weekday = ['日', '一', '二', '三', '四', '五', '六'][date.getDay()]
  return `${m} 月 ${d} 日 · 周${weekday}`
}
