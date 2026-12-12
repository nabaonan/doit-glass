import { HugeiconsIcon } from '@hugeicons/react'
import {
  Calendar03Icon,
  ChartHistogramIcon,
  CheckmarkCircle02Icon,
  Home03Icon,
  Settings01Icon,
} from '@hugeicons/core-free-icons'
import { GlassTabs } from '@/components/liquid-glass'
import { uiActions } from '@/stores/ui'
import { useStore } from '@/lib/store'
import { uiStore } from '@/stores/ui'
import type { PageId } from '@/domain/types'

const OPTIONS = [
  { value: 'today' as const, label: '今日', icon: <HugeiconsIcon icon={Home03Icon} /> },
  { value: 'stats' as const, label: '统计', icon: <HugeiconsIcon icon={ChartHistogramIcon} /> },
  { value: 'calendar' as const, label: '月历', icon: <HugeiconsIcon icon={Calendar03Icon} /> },
  { value: 'settings' as const, label: '设置', icon: <HugeiconsIcon icon={Settings01Icon} /> },
]

/** 品牌标识：勾形 + 名称，与其它三端视觉连续。 */
export function Brand(): React.ReactNode {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="flex size-9 items-center justify-center rounded-[12px] text-white shadow-sm"
        style={{ background: 'linear-gradient(145deg, #34C7A8, #22B8CF)' }}
        aria-hidden
      >
        <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-5" strokeWidth={2.4} />
      </span>
      <div className="leading-none">
        <b className="text-[17px] font-bold tracking-tight" style={{ color: 'var(--app-ink)' }}>
          doit
        </b>
        <small className="ml-1.5 text-[11px] font-medium" style={{ color: 'var(--app-ink-3)' }}>
          glass
        </small>
      </div>
    </div>
  )
}

/** 主导航：玻璃分段控件（组件库的 Travel / GlassTabs）。 */
export function NavTabs(): React.ReactNode {
  const { page } = useStore(uiStore)
  return (
    <GlassTabs<PageId>
      aria-label="主导航"
      value={page}
      onValueChange={(v) => uiActions.navigate(v)}
      options={OPTIONS}
      size="md"
    />
  )
}