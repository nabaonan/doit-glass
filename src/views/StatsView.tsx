import { useMemo, useState } from 'react'
import { GlassCard, GlassTabs } from '@/components/liquid-glass'
import { DonutChart, Heatmap, LineChart } from '@/components/app/Charts'
import { categoryShare, dailyCounts, trendBuckets } from '@/domain/stats'
import { useStore } from '@/lib/store'
import { tasksStore } from '@/stores/tasks'
import { uiStore, uiActions } from '@/stores/ui'
import type { StatsRange } from '@/domain/types'

const RANGES = [
  { value: 'week' as const, label: '近一周' },
  { value: 'month' as const, label: '近一月' },
  { value: 'year' as const, label: '近一年' },
]

/** 热力图卡片的固定高度：色块在这个高度里取最大正方形，不再随窗口拉伸。 */
const HEAT_CARD_H = 320

/** 统计：完成热力图 / 分类占比 / 完成趋势。 */
export function StatsView(): React.ReactNode {
  const state = useStore(tasksStore)
  const { range } = useStore(uiStore)
  const [hoverDay, setHoverDay] = useState<string | null>(null)

  const counts = useMemo(
    () => dailyCounts(state.root, range, state.today),
    [state.root, state.today, range],
  )
  const share = useMemo(
    () => categoryShare(state.root, range, state.today, state.categories.filter((c) => c.deletedAt === null)),
    [state.root, state.categories, state.today, range],
  )
  const buckets = useMemo(
    () => trendBuckets(state.root, range, state.today),
    [state.root, state.today, range],
  )
  const colors = useMemo(
    () => Object.fromEntries(state.categories.map((c) => [c.name, c.color])),
    [state.categories],
  )

  const totalDone = [...counts.values()].reduce((s, n) => s + n, 0)
  const activeDays = [...counts.values()].filter((n) => n > 0).length
  const avg = activeDays ? (totalDone / activeDays).toFixed(1) : '0'

  return (
    <div className="app-scroll flex h-full flex-col gap-3 overflow-y-auto pr-0.5">
      {/* 区间选择：玻璃分段控件 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <GlassTabs<StatsRange>
          aria-label="统计区间"
          value={range}
          onValueChange={(v) => uiActions.setRange(v)}
          options={RANGES}
          size="md"
        />
        <div className="flex items-center gap-4 px-1">
          <Stat label="完成总数" value={String(totalDone)} />
          <Divider />
          <Stat label="有产出天数" value={String(activeDays)} />
          <Divider />
          <Stat label="日均" value={avg} />
        </div>
      </div>

      {/* 第一行：左半屏热力图（固定高度）+ 右侧分类占比 */}
      <div className="grid shrink-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <Panel
          title="完成热力图"
          hint={hoverDay ? `${hoverDay} · 完成 ${counts.get(hoverDay) ?? 0} 项` : hintOf(range)}
          style={{ height: HEAT_CARD_H }}
        >
          <Heatmap counts={counts} range={range} today={state.today} onHover={setHoverDay} />
        </Panel>

        <Panel title="分类占比" hint="按分类统计区间内完成的顶级任务" style={{ height: HEAT_CARD_H }}>
          <DonutChart data={share} colors={colors} layout="row" />
        </Panel>
      </div>

      <Panel
        title={range === 'year' ? '每月完成趋势' : '每日完成趋势'}
        hint={range === 'year' ? '近 12 个月的完成数' : '区间内每日完成数'}
      >
        <LineChart buckets={buckets} />
      </Panel>
    </div>
  )
}

function hintOf(range: StatsRange): string {
  if (range === 'year') return '纵轴为星期，横轴为周'
  if (range === 'month') return '横轴为星期，每行一周'
  return '横轴为星期'
}

/**
 * 统计卡片：组件库自带的 GlassCard（透明玻璃）。
 * `live` 让玻璃每帧重绘背后的液态金属背景。
 */
function Panel({
  title,
  hint,
  children,
  style,
}: {
  title: string
  hint?: string
  children: React.ReactNode
  style?: React.CSSProperties
}): React.ReactNode {
  return (
    <GlassCard
      live
      material="clear"
      tint={0.34}
      blur={16}
      className="flex min-h-0 flex-col gap-3 rounded-[24px] p-5"
      style={style}
    >
      <div className="flex shrink-0 items-center justify-between gap-3">
        <h3 className="text-[14px] font-bold" style={{ color: 'var(--app-ink)' }}>
          {title}
        </h3>
        {hint && (
          <span className="truncate text-[11.5px]" style={{ color: 'var(--app-ink-3)' }}>
            {hint}
          </span>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </GlassCard>
  )
}

function Stat({ label, value }: { label: string; value: string }): React.ReactNode {
  return (
    <div className="flex flex-col">
      <span className="text-[17px] font-bold tabular-nums leading-tight" style={{ color: 'var(--app-ink)' }}>
        {value}
      </span>
      <span className="text-[11px] font-medium" style={{ color: 'var(--app-ink-3)' }}>
        {label}
      </span>
    </div>
  )
}

function Divider(): React.ReactNode {
  return <span className="h-7 w-px" style={{ background: 'color-mix(in srgb, var(--app-ink) 10%, transparent)' }} />
}
