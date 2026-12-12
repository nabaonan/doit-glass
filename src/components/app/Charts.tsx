/**
 * 统计图表 —— 纯 SVG / DOM 手绘，不引第三方图表库。
 * 原因：玻璃组件库自带 WebGL2 引擎，再叠一个 Canvas 图表库会让内存与合成层翻倍；
 * 这三张图（热力图 / 环形图 / 折线图）用 SVG 就够，且能直接跟随主题色。
 */

import { useLayoutEffect, useMemo, useRef, useState } from 'react'

import { GlassLens } from '@/components/liquid-glass/glass-lens'
import { addDays, dayKey } from '@/domain/date'
import type { StatsRange } from '@/domain/types'

/* ------------------------------------------------------------------ */
/* 共用：图表悬浮提示                                                   */
/* ------------------------------------------------------------------ */

/** 深色气泡，跟随指针；`x/y` 是相对所在容器左上角的像素坐标。 */
function ChartTip({ x, y, children }: { x: number; y: number; children: React.ReactNode }): React.ReactNode {
  return (
    <div
      className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full rounded-[10px] px-2.5 py-1.5 text-[11.5px] font-semibold whitespace-nowrap shadow-lg"
      style={{
        left: x,
        top: Math.max(2, y - 8),
        background: 'color-mix(in srgb, var(--app-ink) 90%, transparent)',
        color: 'var(--app-bg)',
      }}
    >
      {children}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 热力图                                                              */
/* ------------------------------------------------------------------ */

const WD = ['一', '二', '三', '四', '五', '六', '日']
const WEEKDAY_MON0 = (d: Date): number => (d.getDay() + 6) % 7

type HeatCell = { key: string; col: number; row: number }
type HeatLayout = {
  cols: number
  rows: number
  cells: HeatCell[]
  /** 顶部坐标轴：周 / 月是星期，年是月份缩写 */
  topAxis?: string[]
  /** 左侧坐标轴：只有「年」视图把星期放在纵轴 */
  leftAxis?: string[]
  /** 年视图顶部稀疏的月份标签 */
  monthMarks?: Array<{ col: number; label: string }>
  /** 间距与格子边长的比例：行列共用同一个值，保证上下左右间距严格相等。 */
  ratio: number
}

/**
 * 三种区间的热力图布局（口径与四端一致，只数区间内完成的顶级任务）：
 *  - 近一周：7 列 = 星期一到星期日，1 行；
 *  - 近一月：7 列 = 星期，行 = 周（30 天按真实星期对齐）；
 *  - 近一年：纵轴 = 星期（GitHub 贡献图），横轴 = 周。
 */
function buildHeat(range: StatsRange, today: number): HeatLayout {
  if (range === 'week') {
    const start = addDays(today, -6)
    const cells = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i)
      return { key: dayKey(d), col: WEEKDAY_MON0(d), row: 0 }
    })
    return { cols: 7, rows: 1, cells, topAxis: WD, ratio: 0.34 }
  }
  if (range === 'month') {
    const start = addDays(today, -29)
    const lead = WEEKDAY_MON0(start)
    const rows = Math.ceil((lead + 30) / 7)
    const cells = Array.from({ length: 30 }, (_, i) => {
      const d = addDays(start, i)
      const idx = lead + i
      return { key: dayKey(d), col: idx % 7, row: Math.floor(idx / 7) }
    })
    return { cols: 7, rows, cells, topAxis: WD, ratio: 0.28 }
  }
  const start = addDays(today, -364)
  const lead = WEEKDAY_MON0(start)
  const cols = Math.ceil((lead + 365) / 7)
  const cells = Array.from({ length: 365 }, (_, i) => {
    const d = addDays(start, i)
    const idx = lead + i
    return { key: dayKey(d), col: Math.floor(idx / 7), row: idx % 7 }
  })
  // 每个月 1 号所在的那一列顶上标出月份，避免 53 列看起来没有刻度
  const monthMarks: Array<{ col: number; label: string }> = []
  cells.forEach((c) => {
    const day = Number(c.key.slice(8))
    const month = Number(c.key.slice(5, 7))
    if (day === 1 || c.key === cells[0].key) {
      if (!monthMarks.some((m) => m.col === c.col)) monthMarks.push({ col: c.col, label: `${month}月` })
    }
  })
  return { cols, rows: 7, cells, leftAxis: WD, monthMarks, ratio: 0.16 }
}

const HEAT_COLORS = ['color-mix(in srgb, var(--app-ink) 7%, transparent)', '#CFEADF', '#9CD9C5', '#5FC2A4', '#2E9C7C']

function heatLevel(n: number): number {
  if (n <= 0) return 0
  if (n <= 2) return 1
  if (n <= 4) return 2
  if (n <= 7) return 3
  return 4
}

/**
 * 完成热力图：格子正方形、圆角，**行间距与列间距严格相等**。
 *
 * 算法：不再「先定格边长、再把余量摊到某一个方向的间距上」（那样会让列间距 44px、
 * 行间距 6px）。改成间距 = 格子边长 × ratio，整块网格按同一比例整体缩放 ——
 * 宽高两个约束同时解出 gap，格子和间距一起长大，所以上下左右间距天然一致，
 * 且至少有一个方向刚好撑满可用空间。
 */
export function Heatmap({
  counts,
  range,
  today,
  onHover,
}: {
  counts: Map<string, number>
  range: StatsRange
  today: number
  onHover?: (key: string | null) => void
}): React.ReactNode {
  const layout = useMemo(() => buildHeat(range, today), [range, today])
  const todayKey = dayKey(today)
  const boxRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [tip, setTip] = useState<{ key: string; n: number; x: number; y: number } | null>(null)

  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const read = (): void => setBox({ w: el.clientWidth, h: el.clientHeight })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const hasTop = !!layout.topAxis || !!layout.monthMarks
  const hasLeft = !!layout.leftAxis
  const TOP_H = hasTop ? 16 : 0
  const TOP_PAD = hasTop ? 6 : 0
  const LEFT_W = hasLeft ? 16 : 0
  const AXIS_PAD = hasLeft ? 8 : 0
  const availW = Math.max(0, box.w - LEFT_W - AXIS_PAD)
  const availH = Math.max(0, box.h - TOP_H - TOP_PAD)

  const { cols, rows, ratio } = layout
  // width = cols·cell + (cols−1)·gap，且 cell = gap / ratio
  // ⇒ width = gap · (cols/ratio + cols − 1)；高度同理。两者取小即得唯一 gap。
  const gapW = availW / (cols / ratio + cols - 1)
  const gapH = availH / (rows / ratio + rows - 1)
  let gap = Math.max(1, Math.min(gapW, gapH))
  // 「近一周」只有一行，7 格会按宽度铺满变成 60px 巨块（像 7 个按钮，不像热力图），
  // 给格子设上限 48px，其余视图不受限（月/年本来就受另一方向约束）。
  const MAX_CELL = rows === 1 ? 48 : 999
  let cell = gap / ratio
  if (cell > MAX_CELL) {
    cell = MAX_CELL
    gap = cell * ratio
  }
  const radius = Math.max(1.5, Math.min(cell * 0.24, 5))
  const gridW = cols * cell + (cols - 1) * gap
  const gridH = rows * cell + (rows - 1) * gap

  const dots = layout.cells.map((c) => {
    const n = counts.get(c.key) ?? 0
    const isToday = c.key === todayKey
    return (
      <span
        key={c.key}
        onMouseEnter={(e) => {
          onHover?.(c.key)
          const host = boxRef.current
          if (!host) return
          const hb = host.getBoundingClientRect()
          const cb = e.currentTarget.getBoundingClientRect()
          setTip({ key: c.key, n, x: cb.left - hb.left + cb.width / 2, y: cb.top - hb.top })
        }}
        onMouseLeave={() => {
          onHover?.(null)
          setTip(null)
        }}
        style={{
          gridColumn: c.col + 1,
          gridRow: c.row + 1,
          background: HEAT_COLORS[heatLevel(n)],
          borderRadius: radius,
          outline: isToday ? '1.5px solid #34C7A8' : 'none',
          outlineOffset: isToday ? 1 : 0,
        }}
      />
    )
  })

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div ref={boxRef} className="relative flex min-h-0 flex-1 items-center justify-center">
        <div
          className="relative"
          style={{ width: LEFT_W + AXIS_PAD + gridW, height: TOP_H + TOP_PAD + gridH }}
        >
          {hasTop && (
            <div
              className="absolute top-0"
              style={{
                left: LEFT_W + AXIS_PAD,
                width: gridW,
                height: TOP_H,
                display: 'grid',
                gridTemplateColumns: `repeat(${cols}, ${cell}px)`,
                columnGap: gap,
              }}
            >
              {layout.monthMarks
                ? layout.monthMarks.map((m) => (
                    <span
                      key={m.col}
                      className="flex items-end text-[10px] leading-none whitespace-nowrap"
                      style={{ gridColumn: m.col + 1, gridRow: 1, color: 'var(--app-ink-3)' }}
                    >
                      {m.label}
                    </span>
                  ))
                : layout.topAxis!.map((l, i) => (
                    <span
                      key={l}
                      className="flex items-end justify-center text-[10.5px] font-medium leading-none"
                      style={{ gridColumn: i + 1, gridRow: 1, color: 'var(--app-ink-3)' }}
                    >
                      {l}
                    </span>
                  ))}
            </div>
          )}

          {hasLeft && (
            <div
              className="absolute"
              style={{
                left: 0,
                top: TOP_H + TOP_PAD,
                width: LEFT_W,
                height: gridH,
                display: 'grid',
                gridTemplateRows: `repeat(${rows}, ${cell}px)`,
                rowGap: gap,
              }}
            >
              {layout.leftAxis!.map((l, i) => (
                <span
                  key={l}
                  className="flex items-center justify-end text-[10px] font-medium leading-none"
                  style={{ gridRow: i + 1, color: 'var(--app-ink-3)' }}
                >
                  {l}
                </span>
              ))}
            </div>
          )}

          {/* 年视图纵轴 7 行、横轴 53 列，格子受宽度限制，高度必然有余量：
              整块居中即可，绝不再把余量塞进行间距（那正是「每行间距太大」的成因）。 */}
          <div
            className="absolute"
            style={{
              left: LEFT_W + AXIS_PAD,
              top: TOP_H + TOP_PAD,
              display: 'grid',
              gridTemplateColumns: `repeat(${cols}, ${cell}px)`,
              gridTemplateRows: `repeat(${rows}, ${cell}px)`,
              columnGap: gap,
              rowGap: gap,
            }}
          >
            {dots}
          </div>
        </div>

        {tip && (
          <ChartTip x={tip.x} y={tip.y}>
            {tip.key.slice(5).replace('-', '月')}日 · 完成 {tip.n} 项
          </ChartTip>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-end gap-1.5 text-[11px] font-medium" style={{ color: 'var(--app-ink-3)' }}>
        少
        {HEAT_COLORS.map((c, i) => (
          <i key={i} className="size-3 rounded-[4px]" style={{ background: c }} />
        ))}
        多
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 环形图                                                              */
/* ------------------------------------------------------------------ */

export function DonutChart({
  data,
  colors,
  layout = 'column',
}: {
  data: Array<{ name: string; count: number }>
  colors: Record<string, string>
  /** `row`：环形图与图例左右并排，适合高度有限、宽度充足的卡片。 */
  layout?: 'column' | 'row'
}): React.ReactNode {
  const total = data.reduce((s, d) => s + d.count, 0)
  const size = layout === 'row' ? 152 : 168
  const stroke = layout === 'row' ? 22 : 26
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const [hover, setHover] = useState<{ name: string; count: number; pct: number; x: number; y: number } | null>(null)

  /**
   * 先算出每一段的起止角度与圆心位置：画环和算提示气泡都依赖同一份数据，
   * 避免在 map 里用可变 offset 累积（StrictMode 下双执行容易错位）。
   */
  const segs = useMemo(() => {
    let acc = 0
    return data
      .filter((d) => d.count > 0)
      .map((d) => {
        const len = (d.count / total) * c
        const start = (acc / c) * 360
        const offset = acc
        acc += len
        const end = (acc / c) * 360
        const mid = ((start + end) / 2 - 90) * (Math.PI / 180)
        return {
          name: d.name,
          count: d.count,
          pct: total ? (d.count / total) * 100 : 0,
          len,
          offset,
          // 气泡放在环的中线处
          x: size / 2 + r * Math.cos(mid),
          y: size / 2 + r * Math.sin(mid),
        }
      })
  }, [data, total, c, r, size])

  const ring =
    total === 0 ? (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          stroke="color-mix(in srgb, var(--app-ink) 8%, transparent)"
        />
      </svg>
    ) : (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {segs.map((s) => (
          <circle
            key={s.name}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            stroke={colors[s.name] ?? '#7C96B0'}
            strokeDasharray={`${s.len} ${c - s.len}`}
            strokeDashoffset={-s.offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            strokeLinecap="butt"
            style={{ cursor: 'pointer', transition: 'opacity 120ms' }}
            opacity={hover && hover.name !== s.name ? 0.45 : 1}
            onMouseEnter={() => setHover({ name: s.name, count: s.count, pct: s.pct, x: s.x, y: s.y })}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>
    )

  const center = (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
      {hover ? (
        <>
          <span className="text-[19px] font-bold tabular-nums leading-none" style={{ color: 'var(--app-ink)' }}>
            {Math.round(hover.pct)}%
          </span>
          <span className="mt-1 max-w-[70%] truncate text-[10.5px] font-medium" style={{ color: 'var(--app-ink-3)' }}>
            {hover.name || '无分类'}
          </span>
        </>
      ) : (
        <>
          <span className="text-[22px] font-bold tabular-nums leading-none" style={{ color: 'var(--app-ink)' }}>
            {total}
          </span>
          <span className="mt-1 text-[11px]" style={{ color: 'var(--app-ink-3)' }}>
            完成
          </span>
        </>
      )}
    </div>
  )

  const legend = (
    <div
      className={`app-scroll flex min-h-0 flex-col gap-1.5 overflow-y-auto ${layout === 'row' ? 'flex-1' : 'max-h-32 w-full'}`}
    >
      {data.length === 0 && (
        <p className="text-[12.5px]" style={{ color: 'var(--app-ink-3)' }}>
          这个区间还没有完成记录
        </p>
      )}
      {data.map((d) => (
        <div
          key={d.name}
          className="flex items-center gap-2 rounded-[6px] px-1 text-[12.5px] transition-opacity"
          style={{ opacity: hover && hover.name !== d.name ? 0.5 : 1 }}
          onMouseEnter={() => {
            const s = segs.find((x) => x.name === d.name)
            if (s) setHover({ name: s.name, count: s.count, pct: s.pct, x: s.x, y: s.y })
          }}
          onMouseLeave={() => setHover(null)}
        >
          <span className="chip-dot" style={{ background: colors[d.name] ?? '#7C96B0' }} aria-hidden />
          <span className="min-w-0 flex-1 truncate font-medium" style={{ color: 'var(--app-ink-2)' }}>
            {d.name || '无分类'}
          </span>
          <span className="tabular-nums font-semibold" style={{ color: 'var(--app-ink)' }}>
            {d.count}
          </span>
          <span className="w-9 text-right tabular-nums" style={{ color: 'var(--app-ink-3)' }}>
            {Math.round((d.count / total) * 100)}%
          </span>
        </div>
      ))}
    </div>
  )

  // 无完成记录时，环里补一句说明：否则一圈灰底容易被当成「图没画出来」
  const emptyNote =
    total === 0 ? (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="text-[11px] font-medium" style={{ color: 'var(--app-ink-3)' }}>
          暂无数据
        </span>
      </div>
    ) : null

  const tip = hover ? (
    <ChartTip x={hover.x} y={hover.y}>
      {hover.name || '无分类'} · {hover.count} 项 · {Math.round(hover.pct)}%
    </ChartTip>
  ) : null

  if (layout === 'row') {
    return (
      <div className="flex h-full min-h-0 items-center gap-4">
        <div className="relative shrink-0">
          {ring}
          {center}
          {emptyNote}
          {tip}
        </div>
        {legend}
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-4 py-2">
      <div className="relative">
        {ring}
        {center}
        {emptyNote}
        {tip}
      </div>
      {legend}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 折线图                                                              */
/* ------------------------------------------------------------------ */

/** 桶标签转人话：`2026-12-05` → `12月5日`，`2026-12` → `2026年12月`。 */
function fmtBucketLabel(label: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(label)
  if (m) return `${Number(m[2])}月${Number(m[3])}日`
  const ym = /^(\d{4})-(\d{2})$/.exec(label)
  if (ym) return `${Number(ym[1])}年${Number(ym[2])}月`
  return label
}

export function LineChart({
  buckets,
}: {
  buckets: Array<{ label: string; count: number }>
}): React.ReactNode {
  const H = 200
  const pad = { l: 32, r: 12, t: 12, b: 26 }
  const innerH = H - pad.t - pad.b
  const total = buckets.reduce((s, b) => s + b.count, 0)
  const max = Math.max(1, ...buckets.map((b) => b.count))
  const ticks = 4
  const step = Math.max(1, Math.ceil(buckets.length / 7))

  // 容器实际宽度：SVG 拉伸到容器宽度后，鼠标 x 才能换算成正确的数据点。
  const boxRef = useRef<HTMLDivElement>(null)
  const [boxW, setBoxW] = useState(0)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const read = (): void => setBoxW(el.clientWidth)
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const W = Math.max(220, boxW || 520)
  const innerW = W - pad.l - pad.r

  const pts = buckets.map((b, i) => {
    const x = pad.l + (buckets.length === 1 ? innerW / 2 : (i / (buckets.length - 1)) * innerW)
    const y = pad.t + innerH - (b.count / max) * innerH
    return { x, y, ...b }
  })
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const area = `${line} L${pts[pts.length - 1].x.toFixed(1)},${pad.t + innerH} L${pts[0].x.toFixed(1)},${pad.t + innerH} Z`

  /** 鼠标横坐标 → 最近的数据点索引（按 x 折半最近，比逐点命中宽容得多）。 */
  const pickIndex = (clientX: number): number | null => {
    const el = boxRef.current
    if (!el || !pts.length) return null
    const rect = el.getBoundingClientRect()
    // 容器宽度与实际绘制宽度一致（W 取的就是 clientWidth），故直接线性换算
    const svgX = ((clientX - rect.left) / rect.width) * W
    let best = 0
    let bestD = Infinity
    pts.forEach((p, i) => {
      const d = Math.abs(p.x - svgX)
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    return best
  }

  const hovered = hoverIdx !== null ? pts[hoverIdx] : null

  return (
    <div ref={boxRef} className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        className="chart-svg"
        role="img"
        aria-label="完成趋势"
        onMouseMove={(e) => setHoverIdx(pickIndex(e.clientX))}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="line-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34C7A8" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#34C7A8" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const y = pad.t + (i / ticks) * innerH
          const val = Math.round(max - (i / ticks) * max)
          return (
            <g key={i}>
              <line
                x1={pad.l}
                y1={y}
                x2={W - pad.r}
                y2={y}
                stroke="color-mix(in srgb, var(--app-ink) 8%, transparent)"
                strokeWidth="1"
              />
              <text x={pad.l - 6} y={y + 3.5} textAnchor="end" fontSize="10" fill="var(--app-ink-3)">
                {val}
              </text>
            </g>
          )
        })}
        {total > 0 && <path d={area} fill="url(#line-fill)" />}
        {total > 0 && (
          <path d={line} fill="none" stroke="#34C7A8" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
        )}
        {total === 0 &&
          pts.map((p) => (
            <circle key={p.label} cx={p.x} cy={p.y} r="2" fill="color-mix(in srgb, var(--app-ink) 18%, transparent)" />
          ))}

        {/* 悬停参考线：整条竖线，标出当前点位 */}
        {hovered && (
          <line
            x1={hovered.x}
            y1={pad.t}
            x2={hovered.x}
            y2={pad.t + innerH}
            stroke="color-mix(in srgb, var(--app-ink) 22%, transparent)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        )}

        {pts.map((p, i) =>
          i % step === 0 || i === pts.length - 1 ? (
            <g key={p.label}>
              {total > 0 && <circle cx={p.x} cy={p.y} r="3" fill="#fff" stroke="#34C7A8" strokeWidth="2" />}
              <text x={p.x} y={H - 8} textAnchor="middle" fontSize="9.5" fill="var(--app-ink-3)">
                {p.label.length > 5 ? p.label.slice(5) : p.label}
              </text>
            </g>
          ) : null,
        )}

        {/* 悬停点的强调圆点（画在最后，压住参考线） */}
        {hovered && (
          <circle cx={hovered.x} cy={hovered.y} r="4.5" fill="#fff" stroke="#34C7A8" strokeWidth="2.5" />
        )}

        {/* 透明命中层：整张图都能触发，不依赖精确落在折线上 */}
        <rect x={0} y={0} width={W} height={H} fill="transparent" />
      </svg>

      {hovered && (
        <ChartTip x={(hovered.x / W) * (boxW || W)} y={(hovered.y / H) * H}>
          {fmtBucketLabel(hovered.label)} · 完成 {hovered.count} 项
        </ChartTip>
      )}

      {total === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span
            className="rounded-full px-3 py-1 text-[12.5px] font-medium"
            style={{ color: 'var(--app-ink-3)', background: 'color-mix(in srgb, var(--app-bg) 70%, transparent)' }}
          >
            这个区间还没有完成记录
          </span>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 月历（液态玻璃）                                                     */
/* ------------------------------------------------------------------ */

/**
 * 月历：格子本身就是玻璃分段控件的「选项」，选中日用组件库的 GlassLens 当游标 ——
 * 换一天时那块玻璃会从旧日期滑到新日期，沿途折射后面的数字，正是液态玻璃的手感。
 *
 * 尺寸：格子边长按容器大小自适应，但**上限 76px**（正常日历大小）—— 桌面端卡片高、
 * 日历就跟着放大到舒适尺寸；卡片矮也不会把 42 格挤成一条。绝不 aspect-square 撑满整卡。
 */
export function MonthCalendar({
  year,
  month,
  selected,
  today,
  doneByDay,
  onSelect,
}: {
  year: number
  month: number
  selected: string
  today: string
  doneByDay: Map<string, number>
  onSelect: (key: string) => void
}): React.ReactNode {
  const GAP = 6
  const HEAD_H = 24
  const MAX_CELL = 62
  const MIN_CELL = 36

  const cells = useMemo(() => {
    const first = new Date(year, month, 1)
    const lead = WEEKDAY_MON0(first)
    const gridStart = addDays(first, -lead)
    const rows = Math.ceil((lead + new Date(year, month + 1, 0).getDate()) / 7)
    return { rows, list: Array.from({ length: rows * 7 }, (_, i) => {
      const d = addDays(gridStart, i)
      return { dayKey: dayKey(d), day: d.getDate(), inMonth: d.getMonth() === month }
    }) }
  }, [year, month])

  const boxRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const read = (): void => setBox({ w: el.clientWidth, h: el.clientHeight })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // 宽度能放几格、高度能放几行，取小者；再夹到 [MIN, MAX] 的「正常日历」区间
  const byW = box.w > 0 ? (box.w - GAP * 6) / 7 : MAX_CELL
  const byH = box.h > 0 ? (box.h - HEAD_H - GAP * (cells.rows - 1)) / cells.rows : MAX_CELL
  const cell = Math.max(MIN_CELL, Math.min(MAX_CELL, Math.floor(Math.min(byW, byH))))

  return (
    <div ref={boxRef} className="flex min-h-0 flex-1 items-center justify-center">
      <div
        role="radiogroup"
        aria-label="选择日期"
        data-glass-host=""
        className="relative isolate grid select-none"
        style={{
          gridTemplateColumns: `repeat(7, ${cell}px)`,
          gridAutoRows: `${cell}px`,
          columnGap: GAP,
          rowGap: GAP,
        }}
      >
        <GlassLens value={selected} orientation="horizontal" />
        {WD.map((d) => (
          <div
            key={d}
            className="flex items-end justify-center pb-1 text-[11px] font-semibold"
            style={{ color: 'var(--app-ink-3)', height: HEAD_H }}
          >
            {d}
          </div>
        ))}
        {cells.list.map((cellInfo) => {
          const count = doneByDay.get(cellInfo.dayKey) ?? 0
          const isSel = cellInfo.inMonth && cellInfo.dayKey === selected
          const isToday = cellInfo.inMonth && cellInfo.dayKey === today
          return (
            <button
              key={cellInfo.dayKey}
              type="button"
              role="radio"
              aria-checked={isSel}
              aria-label={cellInfo.dayKey}
              disabled={!cellInfo.inMonth}
              onClick={() => onSelect(cellInfo.dayKey)}
              className="relative flex cursor-pointer items-center justify-center rounded-[14px] transition-colors disabled:cursor-default"
              style={{
                color: isSel ? '#fff' : cellInfo.inMonth ? 'var(--app-ink)' : 'color-mix(in srgb, var(--app-ink) 22%, transparent)',
                fontWeight: isSel || isToday ? 700 : 500,
              }}
            >
              {isSel && (
                <span
                  aria-hidden
                  data-glass-highlight=""
                  className="absolute inset-0 rounded-[14px] bg-[#34C7A8] [[data-glass-moving]_&]:opacity-0"
                />
              )}
              {/* 今天：选中时由玻璃游标本身表示，未选中时给一圈薄荷色内描边 */}
              {isToday && !isSel && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 rounded-[14px]"
                  style={{ boxShadow: 'inset 0 0 0 1.5px #34C7A8' }}
                />
              )}
              <span className="relative z-20 text-[13.5px] tabular-nums leading-none">{cellInfo.day}</span>
              {count > 0 && cellInfo.inMonth && (
                <span
                  className="absolute bottom-1.5 size-1 rounded-full"
                  style={{ background: isSel ? '#fff' : '#34C7A8' }}
                />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
