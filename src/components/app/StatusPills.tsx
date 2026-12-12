import { HugeiconsIcon } from '@hugeicons/react'
import { CloudIcon, SortingAZ02Icon } from '@hugeicons/core-free-icons'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { useStore } from '@/lib/store'
import { tasksStore, taskActions } from '@/stores/tasks'
import { syncStore, syncActions, selectSyncKind, selectIsSyncing } from '@/stores/sync'
import { settingsStore } from '@/stores/settings'
import { uiStore, uiActions } from '@/stores/ui'

/** 顶栏右侧：紧急优先开关 + 同步胶囊 + 日期进度胶囊。 */
export function StatusPills(): React.ReactNode {
  const { sortByPriority } = useStore(tasksStore)
  const { page } = useStore(uiStore)
  // 订阅三个 store，任一变化都会重算状态
  useStore(syncStore)
  useStore(settingsStore)
  const kind = selectSyncKind()
  const syncing = selectIsSyncing()

  return (
    <div className="flex items-center gap-2.5">
      {page === 'today' && (
        <div className="flex items-center gap-2 pr-0.5">
          <HugeiconsIcon
            icon={SortingAZ02Icon}
            className="size-4"
            style={{ color: sortByPriority ? 'var(--color-prio-urgent)' : 'var(--app-ink-3)' }}
          />
          <Switch
            size="sm"
            checked={sortByPriority}
            onChange={() => taskActions.toggleSortByPriority()}
            label="紧急优先"
            labelSide="left"
            color="#DE5B55"
          />
        </div>
      )}
      <SyncPill kind={kind} syncing={syncing} />
      <DatePill />
    </div>
  )
}

const SYNC_META: Record<string, { label: string; color: string }> = {
  syncing: { label: '同步中…', color: '#4A86D6' },
  off: { label: '同步已关闭', color: 'var(--app-ink-3)' },
  ready: { label: '已开启暂未同步', color: '#F2A65A' },
  error: { label: '同步异常', color: '#DE5B55' },
  dirty: { label: '有未同步更改', color: '#E08A34' },
  synced: { label: '已与远程同步', color: '#34C7A8' },
}

function SyncPill({ kind, syncing }: { kind: string; syncing: boolean }): React.ReactNode {
  const meta = SYNC_META[kind] ?? SYNC_META.synced
  return (
    <button
      type="button"
      onClick={() => void syncActions.syncNow()}
      title={kind === 'off' ? '同步已关闭 · 可在设置中开启' : `${meta.label} · 点击立即同步`}
      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[12.5px] font-semibold transition-colors"
      style={{
        borderColor: 'color-mix(in srgb, var(--app-ink) 10%, transparent)',
        background: 'color-mix(in srgb, var(--app-ink) 3%, transparent)',
        color: meta.color,
      }}
    >
      <HugeiconsIcon icon={CloudIcon} className={`size-4 ${syncing ? 'animate-pulse' : ''}`} />
      <span className="hidden whitespace-nowrap sm:inline">{meta.label}</span>
    </button>
  )
}

function DatePill(): React.ReactNode {
  const { root, today } = useStore(tasksStore)
  const todayNodes = root.filter(
    (n) => n.deletedAt === null && n.parentUid === null && (!n.done || n.completedAt === today),
  )
  const done = todayNodes.filter((n) => n.done).length
  const total = todayNodes.length
  const pct = total ? Math.round((done / total) * 100) : 0
  const now = new Date()
  const weekday = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()]

  return (
    <button
      type="button"
      onClick={() => uiActions.navigate('today')}
      title="回到今日 · 今日完成进度"
      className="inline-flex h-10 cursor-pointer items-center gap-2.5 rounded-full border px-3.5 transition-colors"
      style={{
        borderColor: 'color-mix(in srgb, var(--app-ink) 10%, transparent)',
        background: 'color-mix(in srgb, var(--app-ink) 3%, transparent)',
        color: 'var(--app-ink-2)',
      }}
    >
      <span className="hidden text-[12.5px] font-semibold tabular-nums md:inline">
        {now.getMonth() + 1}月{now.getDate()}日 周{weekday}
      </span>
      <ProgressRing pct={pct} />
    </button>
  )
}

function ProgressRing({ pct }: { pct: number }): React.ReactNode {
  const r = 8
  const c = 2 * Math.PI * r
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" className="shrink-0" aria-label={`今日完成 ${pct}%`}>
      <circle cx="10" cy="10" r={r} fill="none" strokeWidth="2.4" stroke="color-mix(in srgb, var(--app-ink) 14%, transparent)" />
      <circle
        cx="10"
        cy="10"
        r={r}
        fill="none"
        strokeWidth="2.4"
        stroke="#34C7A8"
        strokeLinecap="round"
        strokeDasharray={`${(c * pct) / 100} ${c}`}
        transform="rotate(-90 10 10)"
        style={{ transition: 'stroke-dasharray 320ms cubic-bezier(.32,.72,0,1)' }}
      />
    </svg>
  )
}